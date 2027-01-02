import { newId } from '@verses-and-vinyl/domain';
import { useSyncExternalStore } from 'react';
import { demoStore } from '../deviceDemos';
import { sunoClient } from './deviceSuno';
import { createSunoJobs } from './sunoJobs';
import type { JobState } from './sunoJobs';
import { createTakes } from './sunoSongs';

/** The app's one list of Suno requests. */
export const sunoJobs = createSunoJobs({ store: demoStore, create: (request, key) => createTakes(sunoClient, request, key), now: () => Date.now(), newId });

export const useSunoJob = (songId: string): JobState => useSyncExternalStore(sunoJobs.subscribe, () => sunoJobs.state(songId));
