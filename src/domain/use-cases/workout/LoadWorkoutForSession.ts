import { Workout } from '../../entities/Workout';
import { IWorkoutRepository } from '../../ports/WorkoutRepository';
import { RoutineState } from '../routine/RoutineVersions';

/** Sessions can only be recorded for listed workouts, so a routine workout is copied into the list first. */
export async function loadWorkoutForSession(
    repo: IWorkoutRepository,
    routine: RoutineState,
    workoutId: string,
): Promise<Workout | null> {
    const saved = await repo.getWorkoutById(workoutId);
    const planned = [routine.active, routine.pending]
        .flatMap((version) => version?.workouts ?? [])
        .find((workout) => workout.id === workoutId);
    if (!planned || (saved && saved.updatedAt >= planned.updatedAt)) return saved;

    if (saved) await repo.updateWorkout(planned);
    else await repo.saveWorkout(planned);
    return planned;
}
