import { Workout } from '../../entities/Workout';
import { IWorkoutRepository } from '../../ports/WorkoutRepository';
import { RoutineState, RoutineVersion } from '../../use-cases/routine/RoutineVersions';
import { loadWorkoutForSession } from '../../use-cases/workout/LoadWorkoutForSession';
import { mockWorkout } from '../setup';

const planned: Workout = { ...mockWorkout, id: 'routine-workout', scheduledAt: null, updatedAt: new Date(2024, 0, 10) };

function version(...workouts: Workout[]): RoutineVersion {
    return { id: 'v', startsAt: new Date(2024, 0, 1), timezone: 'UTC', anchorDay: 'Segunda-feira', anchorTime: '07:00', meals: [], workouts };
}

function repository(saved: Workout | null) {
    return {
        getWorkoutById: jest.fn(async () => saved),
        saveWorkout: jest.fn(async () => {}),
        updateWorkout: jest.fn(async () => {}),
    };
}

const load = (repo: ReturnType<typeof repository>, routine: RoutineState, id = planned.id) =>
    loadWorkoutForSession(repo as unknown as IWorkoutRepository, routine, id);

describe('loadWorkoutForSession', () => {
    const active: RoutineState = { active: version(planned), pending: null };

    it('saves a routine workout that is not in the list yet', async () => {
        const repo = repository(null);

        await expect(load(repo, active)).resolves.toEqual(planned);
        expect(repo.saveWorkout).toHaveBeenCalledWith(planned);
        expect(repo.updateWorkout).not.toHaveBeenCalled();
    });

    it('also finds workouts of the pending version', async () => {
        const repo = repository(null);

        await expect(load(repo, { active: null, pending: version(planned) })).resolves.toEqual(planned);
        expect(repo.saveWorkout).toHaveBeenCalledWith(planned);
    });

    it('replaces a saved copy that is older than the routine', async () => {
        const repo = repository({ ...planned, updatedAt: new Date(2024, 0, 5) });

        await expect(load(repo, active)).resolves.toEqual(planned);
        expect(repo.updateWorkout).toHaveBeenCalledWith(planned);
        expect(repo.saveWorkout).not.toHaveBeenCalled();
    });

    it.each([
        ['as old as the routine', new Date(2024, 0, 10)],
        ['edited after it', new Date(2024, 0, 12)],
    ])('keeps a saved copy %s', async (_, updatedAt) => {
        const saved = { ...planned, name: 'Edited', updatedAt };
        const repo = repository(saved);

        await expect(load(repo, active)).resolves.toBe(saved);
        expect(repo.saveWorkout).not.toHaveBeenCalled();
        expect(repo.updateWorkout).not.toHaveBeenCalled();
    });

    it('returns workouts outside the routine as stored, or null', async () => {
        await expect(load(repository(mockWorkout), active, mockWorkout.id)).resolves.toBe(mockWorkout);

        const repo = repository(null);
        await expect(load(repo, active, 'unknown')).resolves.toBeNull();
        expect(repo.saveWorkout).not.toHaveBeenCalled();
    });
});
