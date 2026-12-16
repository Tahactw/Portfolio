/**
 * Admin state: the signed-in GitHub client plus a cache of each content
 * file's current items and blob sha. All reads come from the GitHub API on
 * the main branch — never from the deployed site — so the panel is never
 * stale after its own saves.
 */
import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { GitHubClient, GitHubError, blobToBase64, utf8ToBase64 } from './github';
import type { CollectionSpec } from './schema';
import { PROFILE_FILE } from './schema';
import type { CollectionName } from '../lib/types';
import {
  ContentError,
  validateCertificates,
  validateEducation,
  validateExperience,
  validateProfile,
  validateProjects,
  validateSkills,
  validateTestimonials,
} from '../lib/validate';

/* The same validators the site build runs (src/lib/content.ts). The
   editors' own field checks are friendlier but narrower, so content
   they wave through — a blank list entry, a duplicate link, a
   whitespace-only title — used to commit happily and then fail the
   Pages build, leaving the site silently stale. Gate every write on
   the real validator so a save that lands is a save that deploys. */
const COLLECTION_VALIDATORS: Record<CollectionName, (data: unknown) => unknown> = {
  projects: validateProjects,
  certificates: validateCertificates,
  experience: validateExperience,
  education: validateEducation,
  skills: validateSkills,
  testimonials: validateTestimonials,
};

function checkedForBuild<T>(validate: (data: unknown) => unknown, data: T): T {
  /* Validate (and write) a JSON clone: the validators normalize
     whitespace-only optional fields to absent in place, and that
     normalization belongs in the committed file, not in React state
     the editor is still holding. */
  const clone = JSON.parse(JSON.stringify(data)) as T;
  try {
    validate(clone);
  } catch (e) {
    if (e instanceof ContentError) {
      throw new Error(`Not saved — this would break the site build: ${e.message}`);
    }
    throw e;
  }
  return clone;
}

export type Item = Record<string, unknown>;

export interface FileState {
  items: Item[];
  sha: string;
}

export interface ProfileState {
  data: Item;
  sha: string;
}

interface StoreValue {
  client: GitHubClient;
  signOut: () => void;
  files: Record<string, FileState | undefined>;
  profile: ProfileState | undefined;
  loadCollection: (spec: CollectionSpec) => Promise<FileState>;
  saveCollection: (spec: CollectionSpec, items: Item[], message: string) => Promise<void>;
  /** Refetch from GitHub, then write `items` over it (used after a 409). */
  forceSaveCollection: (spec: CollectionSpec, items: Item[], message: string) => Promise<void>;
  loadProfile: () => Promise<ProfileState>;
  saveProfile: (data: Item, message: string) => Promise<void>;
  /** Refetch from GitHub, then write `data` over it (used after a 409). */
  forceSaveProfile: (data: Item, message: string) => Promise<void>;
  uploadMedia: (dir: string, filename: string, blob: Blob) => Promise<string>;
  deleteMedia: (path: string, sha: string) => Promise<void>;
}

const Ctx = createContext<StoreValue | null>(null);

export function useStore(): StoreValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useStore outside provider');
  return v;
}

export { GitHubError };

export function StoreProvider({
  client,
  signOut,
  children,
}: {
  client: GitHubClient;
  signOut: () => void;
  children: ReactNode;
}) {
  const [files, setFiles] = useState<Record<string, FileState | undefined>>({});
  const [profile, setProfile] = useState<ProfileState | undefined>();
  // Mirrors of the state above, updated synchronously with every write.
  // Queued saves run inside the write lock possibly before React re-renders,
  // so reading `files`/`profile` from a render closure there can hand a
  // second queued save the previous save's stale sha and earn a 409.
  const filesRef = useRef<Record<string, FileState | undefined>>({});
  const profileRef = useRef<ProfileState | undefined>(undefined);
  // Loads run outside the write lock (dashboard scan, collection view,
  // media usage check can all fetch the same file), so a slow getFile
  // started before a save can resolve after it and clobber the store
  // with pre-save items and the old sha — the next save then earns a
  // spurious 409 with no other editor involved. Every store update
  // bumps a generation; a load that sees its generation move while it
  // was in flight returns the newer state instead of overwriting it.
  const fileGenRef = useRef<Record<string, number>>({});
  const profileGenRef = useRef(0);
  const updateFile = useCallback((name: string, state: FileState) => {
    fileGenRef.current = {
      ...fileGenRef.current,
      [name]: (fileGenRef.current[name] ?? 0) + 1,
    };
    filesRef.current = { ...filesRef.current, [name]: state };
    setFiles(filesRef.current);
  }, []);
  const updateProfile = useCallback((state: ProfileState) => {
    profileGenRef.current += 1;
    profileRef.current = state;
    setProfile(state);
  }, []);
  // serialise writes so two quick saves can't race each other's sha
  const writeLock = useRef<Promise<unknown>>(Promise.resolve());

  const locked = useCallback(<T,>(fn: () => Promise<T>): Promise<T> => {
    const next = writeLock.current.then(fn, fn);
    writeLock.current = next.catch(() => undefined);
    return next;
  }, []);

  const loadCollection = useCallback(
    async (spec: CollectionSpec): Promise<FileState> => {
      const gen = fileGenRef.current[spec.name] ?? 0;
      const file = await client.getFile(spec.file);
      const newer = filesRef.current[spec.name];
      if (newer && (fileGenRef.current[spec.name] ?? 0) !== gen) return newer;
      if (!file) {
        const state: FileState = { items: [], sha: '' };
        updateFile(spec.name, state);
        return state;
      }
      let items: Item[];
      try {
        const parsed = JSON.parse(file.text) as unknown;
        // A hand-edited collection file that is valid JSON but not an
        // array must surface the recovery instruction below, not load
        // as an empty list whose next save (with the real sha) would
        // silently wipe the file's contents.
        if (!Array.isArray(parsed)) {
          throw new Error('Invalid collection array');
        }
        items = parsed as Item[];
      } catch {
        throw new Error(
          `${spec.file} in the repository is not valid JSON. Restore it from GitHub's file history before editing here.`,
        );
      }
      const state: FileState = { items, sha: file.sha };
      updateFile(spec.name, state);
      return state;
    },
    [client, updateFile],
  );

  const writeCollection = useCallback(
    async (spec: CollectionSpec, items: Item[], message: string, sha: string) => {
      const checked = checkedForBuild(COLLECTION_VALIDATORS[spec.name], items);
      const body = utf8ToBase64(`${JSON.stringify(checked, null, 2)}\n`);
      const res = await client.putFile(spec.file, body, message, sha || undefined);
      updateFile(spec.name, { items: checked, sha: res.sha });
    },
    [client, updateFile],
  );

  const saveCollection = useCallback(
    (spec: CollectionSpec, items: Item[], message: string) =>
      locked(async () => {
        const cur = filesRef.current[spec.name] ?? (await loadCollection(spec));
        await writeCollection(spec, items, message, cur.sha);
      }),
    [loadCollection, writeCollection, locked],
  );

  const forceSaveCollection = useCallback(
    (spec: CollectionSpec, items: Item[], message: string) =>
      locked(async () => {
        const fresh = await loadCollection(spec);
        await writeCollection(spec, items, message, fresh.sha);
      }),
    [loadCollection, writeCollection, locked],
  );

  const loadProfile = useCallback(async (): Promise<ProfileState> => {
    const gen = profileGenRef.current;
    const file = await client.getFile(PROFILE_FILE);
    if (profileRef.current && profileGenRef.current !== gen) {
      return profileRef.current;
    }
    if (!file) throw new Error('profile.json is missing from the repository.');
    // Same guard loadCollection already has: a hand-edited profile.json
    // that is malformed (or valid JSON but not an object) must surface
    // the recovery instruction, not a raw SyntaxError / a cast lie that
    // crashes the profile editor downstream.
    let data: Item;
    try {
      const parsed = JSON.parse(file.text) as unknown;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('Invalid profile object');
      }
      data = parsed as Item;
    } catch {
      throw new Error(
        `${PROFILE_FILE} in the repository is not valid JSON. Restore it from GitHub's file history before editing here.`,
      );
    }
    const state: ProfileState = { data, sha: file.sha };
    updateProfile(state);
    return state;
  }, [client, updateProfile]);

  const writeProfile = useCallback(
    async (data: Item, message: string, sha: string) => {
      const checked = checkedForBuild(validateProfile, data);
      const body = utf8ToBase64(`${JSON.stringify(checked, null, 2)}\n`);
      const res = await client.putFile(PROFILE_FILE, body, message, sha);
      updateProfile({ data: checked, sha: res.sha });
    },
    [client, updateProfile],
  );

  const saveProfile = useCallback(
    (data: Item, message: string) =>
      locked(async () => {
        const cur = profileRef.current ?? (await loadProfile());
        await writeProfile(data, message, cur.sha);
      }),
    [loadProfile, writeProfile, locked],
  );

  // Parity with forceSaveCollection: refetch and write inside the same
  // lock hold, so no queued write can slip between the refetch and the
  // write and re-stale the sha the retry just fetched.
  const forceSaveProfile = useCallback(
    (data: Item, message: string) =>
      locked(async () => {
        const fresh = await loadProfile();
        await writeProfile(data, message, fresh.sha);
      }),
    [loadProfile, writeProfile, locked],
  );

  const uploadMedia = useCallback(
    (dir: string, filename: string, blob: Blob) =>
      locked(async () => {
        const path = `public/media/${dir}/${filename}`;
        // A same-name collision (mediaFilename stamps are millisecond
        // resolution) would otherwise fail inside putFile as a confusing
        // "changed on GitHub" 409; name the real problem up front and
        // leave the existing asset untouched.
        const existing = await client.getFile(path);
        if (existing) {
          throw new Error(`A file named "${filename}" already exists in ${dir}. Rename or retry.`);
        }
        const b64 = await blobToBase64(blob);
        await client.putFile(path, b64, `Upload media: ${filename}`);
        return `/media/${dir}/${filename}`;
      }),
    [client, locked],
  );

  const deleteMedia = useCallback(
    (path: string, sha: string) =>
      locked(async () => {
        await client.deleteFile(path, sha, `Delete media: ${path.split('/').pop()}`);
      }),
    [client, locked],
  );

  const value = useMemo(
    () => ({
      client,
      signOut,
      files,
      profile,
      loadCollection,
      saveCollection,
      forceSaveCollection,
      loadProfile,
      saveProfile,
      forceSaveProfile,
      uploadMedia,
      deleteMedia,
    }),
    [
      client,
      signOut,
      files,
      profile,
      loadCollection,
      saveCollection,
      forceSaveCollection,
      loadProfile,
      saveProfile,
      forceSaveProfile,
      uploadMedia,
      deleteMedia,
    ],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
