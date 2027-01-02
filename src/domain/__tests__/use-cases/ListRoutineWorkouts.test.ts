import { listRoutineWorkouts } from '../../use-cases/routine/ListRoutineWorkouts';
import { RoutineState, RoutineVersion } from '../../use-cases/routine/RoutineVersions';
import { createWorkout } from '../../entities/Workout';

const NOW = new Date(2026, 8, 25, 12, 0); // Friday
const planned = (id: string, name: string) => ({ ...createWorkout({ name, type: 'Weightlifting', exercises: [], scheduledAt: null }), id });
const row = (line: number, day: string, time: string, activity: string) => ({ line, day, time, activity, description: 'd', focus: 'f' });

const version = (overrides: Partial<RoutineVersion> = {}): RoutineVersion => ({
    id: 'v1', startsAt: new Date(2026, 8, 21, 8, 0), timezone: 'UTC', anchorDay: 'Segunda-feira', anchorTime: '08:00',
    meals: [], workouts: [planned('w-fri', 'Sexta A'), planned('w-mon', 'Segunda A')],
    rows: [row(2, 'Sexta-feira', '08:45', 'Musculação'), row(3, 'Sexta-feira', '09:30', 'Café'), row(4, 'Segunda-feira', '18:30', 'HIT')],
    ...overrides,
});

const state = (active: RoutineVersion | null, pending: RoutineVersion | null = null): RoutineState => ({ active, pending });

it('schedules each routine workout on its CSV weekday and time, keeping today even when the time has passed', () => {
    const workouts = listRoutineWorkouts(state(version()), [], NOW);

    expect(workouts.map((w) => [w.id, w.scheduledAt])).toEqual([
        ['w-mon', new Date(2026, 8, 28, 18, 30)],
        ['w-fri', new Date(2026, 8, 25, 8, 45)],
    ]);
});

it('uses the pending version, dated from its start, when there is no active one', () => {
    const pending = version({ startsAt: new Date(2026, 8, 28, 8, 0) });

    const workouts = listRoutineWorkouts(state(null, pending), [], NOW);

    expect(workouts.map((w) => w.scheduledAt)).toEqual([new Date(2026, 8, 28, 18, 30), new Date(2026, 9, 2, 8, 45)]);
});

it('moves a pending workout to the following week when its time falls before the start', () => {
    const pending = version({ startsAt: new Date(2026, 8, 25, 12, 0) });

    const workouts = listRoutineWorkouts(state(null, pending), [], new Date(2026, 8, 24, 12, 0));

    expect(workouts[1].scheduledAt).toEqual(new Date(2026, 9, 2, 8, 45));
});

it('prefers a saved copy that was changed after the routine was imported', () => {
    const newer = { ...planned('w-fri', 'Edited'), updatedAt: new Date(2099, 0, 1) };
    const older = { ...planned('w-mon', 'Stale'), updatedAt: new Date(2000, 0, 1) };

    const workouts = listRoutineWorkouts(state(version()), [newer, older], NOW);

    expect(workouts.map((w) => w.name)).toEqual(['Segunda A', 'Edited']);
});
