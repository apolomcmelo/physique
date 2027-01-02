import { Workout } from '../../entities/Workout';
import { currentPlanFromRoutine } from '../prompt/CurrentPlanSummary';
import { RoutineState, visibleRoutine } from './RoutineVersions';

const WEEKDAYS = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];

function weekdayAt(from: Date, day: string, time: string): Date {
    const target = WEEKDAYS.findIndex((weekday) => weekday.toLowerCase() === day.toLowerCase());
    const [hours, minutes] = time.split(':').map(Number);
    const result = new Date(from);
    result.setDate(result.getDate() + (target - from.getDay() + 7) % 7);
    result.setHours(hours, minutes, 0, 0);
    return result;
}

function firstOnOrAfter(start: Date, day: string, time: string): Date {
    const result = weekdayAt(start, day, time);
    if (result < start) result.setDate(result.getDate() + 7);
    return result;
}

export function listRoutineWorkouts(state: RoutineState, saved: Workout[], now: Date): Workout[] {
    const { active, pending } = visibleRoutine(state, now);
    const version = active ?? pending;
    if (!version) return [];
    const started = version.startsAt <= now;
    return currentPlanFromRoutine(version).workouts.map(({ day, time, workout }) => {
        const copy = saved.find((candidate) => candidate.id === workout.id);
        return {
            ...(copy && copy.updatedAt >= workout.updatedAt ? copy : workout),
            scheduledAt: started ? weekdayAt(now, day!, time!) : firstOnOrAfter(version.startsAt, day!, time!),
        };
    });
}

/** The routine's workouts followed by the saved ones it does not already cover. */
export function withSavedWorkouts(planned: Workout[], saved: Workout[]): Workout[] {
    const ids = new Set(planned.map((workout) => workout.id));
    return [...planned, ...saved.filter((workout) => !ids.has(workout.id))];
}

/** Like the full list, but a routine workout that is over for this week moves to the next one. */
export function listUpcomingWorkouts(state: RoutineState, saved: Workout[], now: Date): Workout[] {
    const overBefore = now.getTime() - 60 * 60 * 1000;
    const planned = listRoutineWorkouts(state, saved, now).map((workout) => {
        const scheduledAt = new Date(workout.scheduledAt!);
        if (scheduledAt.getTime() < overBefore) scheduledAt.setDate(scheduledAt.getDate() + 7);
        return { ...workout, scheduledAt };
    });
    return withSavedWorkouts(planned, saved);
}
