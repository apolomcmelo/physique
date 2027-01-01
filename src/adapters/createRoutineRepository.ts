import { LocalRoutineRepository } from './local/LocalRoutineRepository';
import { SupabaseRoutineRepository } from './supabase/SupabaseRoutineRepository';

export function createRoutineRepository(): LocalRoutineRepository | SupabaseRoutineRepository {
    return process.env.EXPO_PUBLIC_USE_LOCAL_DB === 'true' ? new LocalRoutineRepository() : new SupabaseRoutineRepository();
}
