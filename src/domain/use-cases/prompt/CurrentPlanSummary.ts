import { MealPlanEntry } from '../../entities/MealPlan';
import { Exercise, Workout, WorkoutType } from '../../entities/Workout';
import { CompletedSet, WorkoutSession } from '../../entities/WorkoutSession';
import { RoutineState, RoutineVersion, visibleRoutine } from '../routine/RoutineVersions';

const WORKOUT_ACTIVITIES = ['Calistenia', 'Musculação', 'HIT'];
const WEEKDAYS = ['Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado', 'Domingo'];
const ACTIVITY_BY_TYPE: Record<WorkoutType, string> = { Calisthenics: 'Calistenia', Weightlifting: 'Musculação', HIT: 'HIT' };

export interface PlannedWorkout {
    day: string | null;
    time: string | null;
    activity: string;
    focus: string;
    /** The prescription as written in the CSV, when the workout comes from a routine. */
    prescription: string | null;
    workout: Workout;
}

export interface PlannedMeal {
    day: string;
    time: string;
    meal: string;
    description: string;
    objective: string;
}

export interface CurrentPlan {
    workouts: PlannedWorkout[];
    meals: PlannedMeal[];
}

function weekdayOrder(day: string | null): number {
    const index = WEEKDAYS.findIndex((weekday) => weekday.toLowerCase() === day?.trim().toLowerCase());
    return index < 0 ? WEEKDAYS.length : index;
}

function bySchedule(a: { day: string | null; time: string | null }, b: { day: string | null; time: string | null }): number {
    return weekdayOrder(a.day) - weekdayOrder(b.day) || (a.time ?? '').localeCompare(b.time ?? '');
}

export function currentPlanFromRoutine(version: RoutineVersion): CurrentPlan {
    const rows = version.rows ?? [];
    const workouts = rows
        .filter((row) => WORKOUT_ACTIVITIES.includes(row.activity))
        .map((row, index) => ({
            day: row.day,
            time: row.time,
            activity: row.activity,
            focus: row.focus,
            prescription: row.description,
            workout: version.workouts[index],
        }));
    const meals = rows
        .filter((row) => !WORKOUT_ACTIVITIES.includes(row.activity))
        .map((row) => ({
            day: row.day,
            time: row.time,
            meal: row.activity,
            description: row.description,
            objective: row.focus,
        }));
    return { workouts: workouts.sort(bySchedule), meals: meals.sort(bySchedule) };
}

function clockTime(date: Date): string {
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export function currentPlanFromLists(workouts: Workout[], mealEntries: MealPlanEntry[]): CurrentPlan {
    return {
        workouts: workouts.map((workout) => ({
            day: workout.scheduledAt ? WEEKDAYS[(workout.scheduledAt.getDay() + 6) % 7] : null,
            time: workout.scheduledAt ? clockTime(workout.scheduledAt) : null,
            activity: ACTIVITY_BY_TYPE[workout.type],
            focus: workout.name,
            prescription: null,
            workout,
        })).sort(bySchedule),
        meals: mealEntries.map((entry) => ({
            day: entry.day,
            time: entry.time,
            meal: entry.activity,
            description: entry.description,
            objective: entry.biologicalObjective,
        })).sort(bySchedule),
    };
}

export function currentPlan(state: RoutineState, workouts: Workout[], mealEntries: MealPlanEntry[], now: Date): CurrentPlan {
    const { active } = visibleRoutine(state, now);
    return active ? currentPlanFromRoutine(active) : currentPlanFromLists(workouts, mealEntries);
}

export interface ExercisePerformance {
    date: Date;
    partial: boolean;
    sets: CompletedSet[];
}

function normalizeName(name: string | null | undefined): string {
    return (name ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase();
}

function isSessionOf(session: WorkoutSession, workout: Workout): boolean {
    return session.workoutId === workout.id
        || (session.workoutType === workout.type && normalizeName(session.workoutName) === normalizeName(workout.name));
}

export function latestExercisePerformance(
    workout: Workout,
    exercise: Exercise,
    sessions: WorkoutSession[],
): ExercisePerformance | null {
    const newestFirst = sessions
        .filter((session) => session.status !== 'active')
        .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime());
    // Sessions of other workouts still count, after the workout's own: names differ between routine and list.
    const candidates = [
        ...newestFirst.filter((session) => isSessionOf(session, workout)),
        ...newestFirst.filter((session) => !isSessionOf(session, workout)),
    ];

    for (const session of candidates) {
        const sets = session.sets
            .filter((set) => set.exerciseId === exercise.id || normalizeName(set.exerciseName) === normalizeName(exercise.name))
            .sort((a, b) => a.setNumber - b.setNumber);
        if (sets.length > 0) return { date: session.startedAt, partial: session.status === 'partial', sets };
    }
    return null;
}

function localDate(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function formatDuration(seconds: number): string {
    if (seconds < 60) return `${seconds}s`;
    if (seconds % 60 === 0) return `${seconds / 60}min`;
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}min`;
}

function prescribedAmount(exercise: Exercise): string {
    const amount = exercise.durationSeconds !== null ? formatDuration(exercise.durationSeconds) : exercise.repsPerSet;
    return [exercise.sets !== null ? `${exercise.sets}x` : null, amount].filter((part) => part !== null).join(' ');
}

function prescribedExercise(exercise: Exercise): string {
    const between = exercise.restSecondsBetweenSets;
    const transition = exercise.restSecondsBeforeNextExercise;
    const seconds = exercise.durationSeconds;
    const repeatsDuration = seconds !== null && [`${seconds}s`, formatDuration(seconds)].includes(exercise.notes ?? '');
    return [
        prescribedAmount(exercise),
        exercise.name,
        exercise.weightKg !== null ? `(${exercise.weightKg}kg)` : null,
        exercise.notes && !repeatsDuration ? `(${exercise.notes})` : null,
        between != null ? `(rest: ${between}s)` : null,
        transition != null ? `(${transition}s before next)` : null,
    ].filter(Boolean).join(' ');
}

function latestLoad(sets: CompletedSet[]): string {
    const loads = sets.map((set) => set.weightUsedKg);
    if (loads.every((load) => load === null)) return '';
    if (loads.every((load) => load === loads[0])) return ` @ ${loads[0]}kg`;
    return ` @ ${loads.map((load) => load ?? '-').join(', ')}kg`;
}

function exerciseLine(workout: Workout, exercise: Exercise, sessions: WorkoutSession[]): string {
    const load = exercise.weightKg !== null ? ` @ ${exercise.weightKg}kg` : '';
    const planned = `- ${exercise.name} — planned ${prescribedAmount(exercise)}${load}`;
    const latest = latestExercisePerformance(workout, exercise, sessions);
    if (!latest) return `${planned} — no record yet`;

    const timed = exercise.durationSeconds !== null || latest.sets.some((set) => set.durationSeconds != null);
    const amounts = timed
        ? latest.sets.map((set) => set.durationSeconds != null ? formatDuration(set.durationSeconds) : '-').join(', ')
        : `${latest.sets.map((set) => set.repsCompleted).join(', ')} reps`;
    const when = `${localDate(latest.date)}${latest.partial ? ', partial session' : ''}`;
    const count = `${latest.sets.length} ${latest.sets.length === 1 ? 'set' : 'sets'}`;
    return `${planned} — latest (${when}): ${count}: ${amounts}${latestLoad(latest.sets)}`;
}

export function buildCurrentWorkoutPlanSection(planned: PlannedWorkout[], sessions: WorkoutSession[]): string {
    const blocks = planned.map(({ day, time, activity, focus, prescription, workout }) => [
        `### ${[day, time].filter(Boolean).join(' ') || 'Unscheduled'} — ${activity} — ${focus}`,
        `Prescription: ${prescription ?? workout.exercises.map(prescribedExercise).join(' + ')}`,
        ...workout.exercises.map((exercise) => exerciseLine(workout, exercise, sessions)),
    ].join('\n'));

    return `## Current Workout Plan (with latest performance)
Assume the user follows this plan every week. The only deviations are the loads, reps and durations shown as "latest", which reflect what the user actually did in the most recent session of each exercise.

${blocks.join('\n\n') || 'No current workout plan.'}`;
}

/** Sessions saved locally carry no workout name or type, so take them from the stored workout. */
export function withWorkoutNames(sessions: WorkoutSession[], workouts: Workout[]): WorkoutSession[] {
    return sessions.map((session) => {
        const workout = workouts.find((candidate) => candidate.id === session.workoutId);
        if (!workout) return session;
        return { ...session, workoutName: session.workoutName ?? workout.name, workoutType: session.workoutType ?? workout.type };
    });
}

const RECENT_DAYS = 14;

export function buildRecentSessionsSection(sessions: WorkoutSession[], now: Date): string {
    const since = now.getTime() - RECENT_DAYS * 24 * 60 * 60 * 1000;
    const lines = sessions
        .filter((session) => session.status !== 'active' && session.startedAt.getTime() >= since)
        .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())
        .map((session) => `- ${localDate(session.startedAt)}: ${[
            ACTIVITY_BY_TYPE[session.workoutType as WorkoutType],
            session.workoutName,
            session.status ?? (session.finishedAt ? 'complete' : 'partial'),
            session.finishedAt ? `${Math.round((session.finishedAt.getTime() - session.startedAt.getTime()) / 60000)} min` : null,
        ].filter(Boolean).join(' — ')}`);

    return `## Recent Workout Sessions (last ${RECENT_DAYS} days)
${lines.join('\n') || `No workout sessions in the last ${RECENT_DAYS} days.`}`;
}

export function buildCurrentNutritionPlanSection(meals: PlannedMeal[]): string {
    const days = [...new Set(meals.map((meal) => meal.day))].map((day) => [
        `### ${day}`,
        ...meals
            .filter((meal) => meal.day === day)
            .map((meal) => `- ${meal.time} ${meal.meal}: ${meal.description} (${meal.objective})`),
    ].join('\n'));

    return `## Current Nutrition Plan (planned schedule)
This is what the plan prescribes, not a record of what was eaten. See "Actual Meal Consumption" for what was actually eaten or skipped.

${days.join('\n\n') || 'No current nutrition plan.'}`;
}
