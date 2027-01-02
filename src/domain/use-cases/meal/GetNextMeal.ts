import { MealPlanEntry } from '../../entities/MealPlan';
import { RoutineState, visibleRoutine } from '../routine/RoutineVersions';

const WEEKDAYS = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];

function timeToMinutes(time: string): number {
    const parts = time.split(':');
    if (parts.length < 2) return 0;
    const hours = parseInt(parts[0], 10);
    const minutes = parseInt(parts[1], 10);
    if (isNaN(hours) || isNaN(minutes)) return 0;
    return hours * 60 + minutes;
}

export function getNextMeal(entries: MealPlanEntry[], now: Date): MealPlanEntry | null {
    if (entries.length === 0) return null;

    const currentMinutes = now.getHours() * 60 + now.getMinutes();

    const upcoming = entries
        .filter((e) => timeToMinutes(e.time) > currentMinutes)
        .sort((a, b) => timeToMinutes(a.time) - timeToMinutes(b.time));

    return upcoming[0] ?? null;
}

/** Takes today's meals from the routine, or the stored list when no routine has started. */
export function getNextPlannedMeal(state: RoutineState, stored: MealPlanEntry[], now: Date): MealPlanEntry | null {
    const { active, pending } = visibleRoutine(state, now);
    const version = active ?? pending;
    const today = WEEKDAYS[now.getDay()].toLowerCase();
    const todays = (version?.meals ?? []).filter((meal) => {
        const [hours, minutes] = meal.time.split(':').map(Number);
        const at = new Date(now);
        at.setHours(hours, minutes, 0, 0);
        return meal.day.toLowerCase() === today && at >= version!.startsAt;
    });
    return getNextMeal(active ? todays : todays.length > 0 ? todays : stored, now);
}
