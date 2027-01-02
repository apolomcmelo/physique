import { getNextPlannedMeal } from '../../use-cases/meal/GetNextMeal';
import { RoutineVersion } from '../../use-cases/routine/RoutineVersions';

const NOW = new Date(2026, 8, 25, 12, 0); // Friday
const meal = (id: string, time: string) => ({ id, day: 'Sexta-feira', time, activity: id, description: 'd', biologicalObjective: 'o' });
const version = (startsAt: Date): RoutineVersion => ({
    id: 'v1', startsAt, timezone: 'UTC', anchorDay: 'Sexta-feira', anchorTime: '13:00', meals: [meal('routine', '13:00')], workouts: [],
});
const stored = [meal('stored', '14:00')];

it('keeps the stored meals while the imported routine has not started', () => {
    const state = { active: null, pending: version(new Date(2026, 8, 28, 8, 0)) };

    expect(getNextPlannedMeal(state, stored, NOW)?.id).toBe('stored');
});

it('uses a pending routine that starts later today', () => {
    const state = { active: null, pending: version(new Date(2026, 8, 25, 13, 0)) };

    expect(getNextPlannedMeal(state, stored, NOW)?.id).toBe('routine');
});

it('shows no stored meal once the routine is active and has none left today', () => {
    const state = { active: version(new Date(2026, 8, 21, 8, 0)), pending: null };

    expect(getNextPlannedMeal(state, stored, new Date(2026, 8, 25, 13, 30))).toBeNull();
});
