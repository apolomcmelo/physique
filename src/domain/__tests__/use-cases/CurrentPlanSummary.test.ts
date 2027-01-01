import { buildCurrentNutritionPlanSection, buildCurrentWorkoutPlanSection, buildRecentSessionsSection, currentPlan, withWorkoutNames, currentPlanFromLists, currentPlanFromRoutine, latestExercisePerformance } from '../../use-cases/prompt/CurrentPlanSummary';
import { validateRoutineCsv } from '../../use-cases/routine/ValidateRoutineCsv';
import { RoutineVersion } from '../../use-cases/routine/RoutineVersions';
import { mockWorkout } from '../setup';
import { CompletedSet, WorkoutSession } from '../../entities/WorkoutSession';

const HEADER = 'dia;horário;atividade/refeição;o que fazer/o que comer;foco/motivo';

function routine(...rows: string[]): RoutineVersion {
    const preview = validateRoutineCsv([HEADER, ...rows].join('\n'));
    return {
        id: 'routine-1', startsAt: new Date(2026, 11, 1), timezone: 'UTC',
        anchorDay: preview.firstRow.day, anchorTime: preview.firstRow.time,
        meals: preview.meals, workouts: preview.workouts, rows: preview.rows,
    };
}

const PRESS = '4x 10-12 Supino reto (60kg) (descanso: 15s / 30s transição)';

describe('currentPlanFromRoutine', () => {
    it('pairs each workout row with its workout and keeps the prescription as written', () => {
        const plan = currentPlanFromRoutine(routine(
            'Segunda-feira;06:30;Café da Manhã;3 ovos;Proteína',
            `Segunda-feira;07:00;Musculação;${PRESS};Peitoral`,
            'Quarta-feira;07:00;Calistenia;1x 10min Circuito core;Core',
        ));

        expect(plan.workouts.map(({ workout, ...rest }) => ({ ...rest, exercise: workout.exercises[0].name }))).toEqual([
            { day: 'Segunda-feira', time: '07:00', activity: 'Musculação', focus: 'Peitoral', prescription: PRESS, exercise: 'Supino reto' },
            { day: 'Quarta-feira', time: '07:00', activity: 'Calistenia', focus: 'Core', prescription: '1x 10min Circuito core', exercise: 'Circuito core' },
        ]);
    });

    it('lists every planned meal Monday first, then by time', () => {
        const plan = currentPlanFromRoutine(routine(
            'Domingo;12:00;Almoço;Peixe;Ômega 3',
            'Segunda-feira;12:30;Almoço;Frango;Recuperação',
            'Segunda-feira;06:30;Café da Manhã;3 ovos;Proteína',
        ));

        expect(plan.meals).toEqual([
            { day: 'Segunda-feira', time: '06:30', meal: 'Café da Manhã', description: '3 ovos', objective: 'Proteína' },
            { day: 'Segunda-feira', time: '12:30', meal: 'Almoço', description: 'Frango', objective: 'Recuperação' },
            { day: 'Domingo', time: '12:00', meal: 'Almoço', description: 'Peixe', objective: 'Ômega 3' },
        ]);
    });

    it('is empty when the routine has no rows', () => {
        const version = { ...routine('Domingo;12:00;Almoço;Peixe;Ômega 3'), rows: undefined };

        expect(currentPlanFromRoutine(version)).toEqual({ workouts: [], meals: [] });
    });
});

const storedMeal = { id: 'meal-1', day: 'Terça-feira', time: '12:00', activity: 'Almoço', description: 'Frango', biologicalObjective: 'Recuperação' };

describe('currentPlanFromLists', () => {
    it('takes weekday and time from the workout schedule, leaving unscheduled workouts last', () => {
        const plan = currentPlanFromLists([
            { ...mockWorkout, id: 'free', name: 'Livre', type: 'HIT', scheduledAt: null },
            { ...mockWorkout, id: 'sunday', name: 'Core', type: 'Calisthenics', scheduledAt: new Date(2027, 0, 3, 9, 5) },
            { ...mockWorkout, id: 'monday', name: 'Peito', scheduledAt: new Date(2027, 0, 4, 18, 0) },
        ], []);

        expect(plan.workouts.map(({ workout, ...rest }) => rest)).toEqual([
            { day: 'Segunda-feira', time: '18:00', activity: 'Musculação', focus: 'Peito', prescription: null },
            { day: 'Domingo', time: '09:05', activity: 'Calistenia', focus: 'Core', prescription: null },
            { day: null, time: null, activity: 'HIT', focus: 'Livre', prescription: null },
        ]);
    });

    it('maps stored meal entries in weekday and time order', () => {
        const plan = currentPlanFromLists([], [
            storedMeal,
            { ...storedMeal, id: 'meal-2', day: 'Segunda-feira', time: '06:30', activity: 'Café', description: 'Ovos', biologicalObjective: 'Proteína' },
        ]);

        expect(plan.meals).toEqual([
            { day: 'Segunda-feira', time: '06:30', meal: 'Café', description: 'Ovos', objective: 'Proteína' },
            { day: 'Terça-feira', time: '12:00', meal: 'Almoço', description: 'Frango', objective: 'Recuperação' },
        ]);
    });
});

describe('currentPlan', () => {
    const now = new Date(2027, 0, 1, 12, 0);
    const version = routine('Segunda-feira;07:00;Musculação;3x 10 Supino;Do roteiro');
    const meals = (state: Parameters<typeof currentPlan>[0]) => currentPlan(state, [mockWorkout], [storedMeal], now);

    it('uses only the active routine, even for a kind it does not prescribe', () => {
        const plan = meals({ active: version, pending: null });

        expect(plan.workouts.map((planned) => planned.focus)).toEqual(['Do roteiro']);
        expect(plan.meals).toEqual([]);
    });

    it('treats a pending routine that already started as the current one', () => {
        const plan = meals({ active: null, pending: { ...version, startsAt: new Date(2026, 11, 31) } });

        expect(plan.workouts.map((planned) => planned.focus)).toEqual(['Do roteiro']);
    });

    it('falls back to the stored lists while the only routine is still in the future', () => {
        const plan = meals({ active: null, pending: { ...version, startsAt: new Date(2027, 0, 4) } });

        expect(plan.workouts.map((planned) => planned.focus)).toEqual([mockWorkout.name]);
        expect(plan.meals.map((meal) => meal.description)).toEqual(['Frango']);
    });
});

function set(overrides: Partial<CompletedSet>): CompletedSet {
    return { id: 'set', exerciseId: 'other', setNumber: 1, repsCompleted: 10, weightUsedKg: 60, completedAt: new Date(2026, 11, 1), ...overrides };
}

function session(day: number, sets: CompletedSet[], overrides: Partial<WorkoutSession> = {}): WorkoutSession {
    return {
        id: `session-${day}`, workoutId: 'other-workout', startedAt: new Date(2026, 11, day, 7), finishedAt: new Date(2026, 11, day, 8),
        status: 'complete', sets, ...overrides,
    };
}

describe('latestExercisePerformance', () => {
    const [bench] = mockWorkout.exercises;
    const latest = (...sessions: WorkoutSession[]) => latestExercisePerformance(mockWorkout, bench, sessions);
    const loads = (performance: ReturnType<typeof latest>) => performance?.sets.map((done) => done.weightUsedKg);
    const own = { workoutId: mockWorkout.id };
    const byId = { exerciseId: bench.id };

    it('takes the sets, in set order, of the most recent session of the workout', () => {
        const performance = latest(
            session(20, [set({ ...byId, setNumber: 2, weightUsedKg: 65 }), set({ ...byId, weightUsedKg: 62.5 })], own),
            session(10, [set({ ...byId, weightUsedKg: 55 })], own),
        );

        expect(loads(performance)).toEqual([62.5, 65]);
        expect(performance?.date).toEqual(new Date(2026, 11, 20, 7));
        expect(performance?.partial).toBe(false);
    });

    it('matches a same-named workout and exercise, ignoring accents and case', () => {
        const performance = latest(session(20, [set({ exerciseName: 'BÉNCH press ', weightUsedKg: 70 })],
            { workoutName: mockWorkout.name, workoutType: mockWorkout.type }));

        expect(loads(performance)).toEqual([70]);
    });

    it('prefers a session of the same workout over a newer one of another workout', () => {
        const performance = latest(
            session(25, [set({ exerciseName: bench.name, weightUsedKg: 40 })]),
            session(20, [set({ ...byId, weightUsedKg: 62.5 })], own),
        );

        expect(loads(performance)).toEqual([62.5]);
    });

    it('falls back to the same exercise name in any other workout', () => {
        const performance = latest(session(25, [set({ exerciseName: bench.name, weightUsedKg: 40 })], { workoutName: 'Outro' }));

        expect(loads(performance)).toEqual([40]);
    });

    it('ignores sessions still in progress and flags partial ones', () => {
        const performance = latest(
            session(25, [set({ ...byId, weightUsedKg: 90 })], { ...own, status: 'active', finishedAt: null }),
            session(20, [set({ ...byId, weightUsedKg: 60 })], { ...own, status: 'partial' }),
        );

        expect(loads(performance)).toEqual([60]);
        expect(performance?.partial).toBe(true);
    });

    it('is null when the exercise was never done', () => {
        expect(latest(session(20, [set({ exerciseName: 'Agachamento' })], own))).toBeNull();
    });
});

describe('buildCurrentWorkoutPlanSection', () => {
    const { workouts } = currentPlanFromRoutine(routine(
        `Segunda-feira;07:00;Musculação;${PRESS};Peitoral`,
        'Quarta-feira;07:00;Calistenia;3x 45s Prancha + 1x 10min Corrida;Core',
    ));

    it('states that only the latest values deviate from the plan', () => {
        const text = buildCurrentWorkoutPlanSection(workouts, []);

        expect(text).toContain('## Current Workout Plan (with latest performance)');
        expect(text).toContain('Assume the user follows this plan every week.');
    });

    it('shows each workout as prescribed with planned and latest values per exercise', () => {
        const text = buildCurrentWorkoutPlanSection(workouts, [
            session(28, [
                set({ exerciseName: 'Supino reto', setNumber: 1, repsCompleted: 12, weightUsedKg: 62.5 }),
                set({ exerciseName: 'Supino reto', setNumber: 2, repsCompleted: 11, weightUsedKg: 62.5 }),
            ]),
        ]);

        expect(text).toContain(`### Segunda-feira 07:00 — Musculação — Peitoral
Prescription: ${PRESS}
- Supino reto — planned 4x 10 @ 60kg — latest (2026-12-28): 2 sets: 12, 11 reps @ 62.5kg`);
        expect(text).toContain('- Prancha — planned 3x 45s — no record yet');
    });

    it('shows durations, per-set loads and partial sessions', () => {
        const text = buildCurrentWorkoutPlanSection(workouts, [
            session(28, [
                set({ exerciseName: 'Prancha', setNumber: 1, durationSeconds: 45, weightUsedKg: null }),
                set({ exerciseName: 'Prancha', setNumber: 2, durationSeconds: 80, weightUsedKg: null }),
                set({ exerciseName: 'Corrida', durationSeconds: 900, weightUsedKg: null }),
                set({ exerciseName: 'Supino reto', setNumber: 1, weightUsedKg: 60 }),
                set({ exerciseName: 'Supino reto', setNumber: 2, weightUsedKg: 65 }),
            ], { status: 'partial' }),
        ]);

        expect(text).toContain('- Prancha — planned 3x 45s — latest (2026-12-28, partial session): 2 sets: 45s, 1:20min');
        expect(text).toContain('- Corrida — planned 1x 10min — latest (2026-12-28, partial session): 1 set: 15min');
        expect(text).toContain('2 sets: 10, 10 reps @ 60, 65kg');
    });

    it('writes the prescription from the exercises when there is no CSV text', () => {
        const text = buildCurrentWorkoutPlanSection(currentPlanFromLists([{ ...mockWorkout, scheduledAt: null }], []).workouts, []);

        expect(text).toContain(`### Unscheduled — Musculação — Upper Body Strength
Prescription: 3x 10 Bench Press (60kg) + 3x 8 Pull Up (Bodyweight)`);
    });

    it('does not repeat a duration the parser also stored as a note', () => {
        const [parsed] = routine('Segunda-feira;07:00;Calistenia;1x 10min Corrida + 3x 60s Prancha;Core').workouts;

        const text = buildCurrentWorkoutPlanSection(currentPlanFromLists([parsed], []).workouts, []);

        expect(text).toContain('Prescription: 1x 10min Corrida + 3x 1min Prancha\n');
    });

    it('says so when there is no workout plan', () => {
        expect(buildCurrentWorkoutPlanSection([], [])).toContain('No current workout plan.');
    });
});

describe('withWorkoutNames', () => {
    it('fills name and type from the stored workout, keeping what the session already recorded', () => {
        const [filled, kept, unknown] = withWorkoutNames([
            session(20, [], { workoutId: mockWorkout.id }),
            session(21, [], { workoutId: mockWorkout.id, workoutName: 'Antigo', workoutType: 'HIT' }),
            session(22, []),
        ], [mockWorkout]);

        expect([filled.workoutName, filled.workoutType]).toEqual([mockWorkout.name, mockWorkout.type]);
        expect([kept.workoutName, kept.workoutType]).toEqual(['Antigo', 'HIT']);
        expect(unknown.workoutName).toBeUndefined();
    });
});

describe('buildRecentSessionsSection', () => {
    const now = new Date(2026, 11, 31, 12, 0);
    const named = { workoutName: 'Peitoral', workoutType: 'Weightlifting' };

    it('lists the sessions of the last 14 days, newest first, without ids', () => {
        const text = buildRecentSessionsSection([
            session(17, [], { workoutName: 'Fora da janela', startedAt: new Date(2026, 11, 17, 11, 59) }),
            session(17, [], { ...named, status: 'partial', startedAt: new Date(2026, 11, 17, 12, 0), finishedAt: new Date(2026, 11, 17, 12, 41) }),
            session(30, [], named),
            session(31, [], { workoutName: 'Em andamento', status: 'active', finishedAt: null }),
        ], now);

        expect(text).toBe(`## Recent Workout Sessions (last 14 days)
- 2026-12-30: Musculação — Peitoral — complete — 60 min
- 2026-12-17: Musculação — Peitoral — partial — 41 min`);
    });

    it('omits what a session did not record', () => {
        expect(buildRecentSessionsSection([session(30, [], { finishedAt: null, status: 'partial' })], now))
            .toContain('- 2026-12-30: partial');
    });

    it('says so when there are none', () => {
        expect(buildRecentSessionsSection([], now)).toContain('No workout sessions in the last 14 days.');
    });
});

describe('buildCurrentNutritionPlanSection', () => {
    it('lists planned meals under each weekday and says they are not a record of intake', () => {
        const { meals } = currentPlanFromRoutine(routine(
            'Terça-feira;12:30;Almoço;Peixe;Ômega 3',
            'Segunda-feira;06:30;Café da Manhã;3 ovos;Proteína',
            'Segunda-feira;12:30;Almoço;Frango;Recuperação',
        ));

        const text = buildCurrentNutritionPlanSection(meals);

        expect(text).toContain('## Current Nutrition Plan (planned schedule)');
        expect(text).toContain('not a record of what was eaten');
        expect(text).toContain(`### Segunda-feira
- 06:30 Café da Manhã: 3 ovos (Proteína)
- 12:30 Almoço: Frango (Recuperação)

### Terça-feira
- 12:30 Almoço: Peixe (Ômega 3)`);
    });

    it('says so when there is no nutrition plan', () => {
        expect(buildCurrentNutritionPlanSection([])).toContain('No current nutrition plan.');
    });
});
