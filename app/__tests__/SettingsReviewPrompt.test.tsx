import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import { mockUser, mockWorkout, mockMealEntries } from '../../src/domain/__tests__/setup';

const mockGetRoutineState = jest.fn(async () => ({ active: null, pending: null }));
const mockGetWorkouts = jest.fn(async () => [mockWorkout]);
const mockGetMealPlan = jest.fn(async () => [{ ...mockMealEntries[0], day: 'Segunda-feira' }]);
const mockGetSessions = jest.fn(async () => [{
    id: 'session-1', workoutId: mockWorkout.id, startedAt: new Date(), finishedAt: new Date(), status: 'complete',
    sets: [{ id: 'set-1', exerciseId: 'exercise-1', setNumber: 1, repsCompleted: 10, weightUsedKg: 67.5, completedAt: new Date() }],
}]);
const mockEmpty = jest.fn(async () => []);

jest.mock('../../src/adapters/local/LocalRoutineRepository', () => ({ LocalRoutineRepository: class { getState = mockGetRoutineState; } }));
jest.mock('../../src/adapters/supabase/SupabaseRoutineRepository', () => ({ SupabaseRoutineRepository: class { getState = mockGetRoutineState; } }));
jest.mock('../../src/infrastructure/supabase/client', () => ({ supabase: {} }));
jest.mock('expo-router', () => ({
    router: { push: jest.fn(), replace: jest.fn() },
    useFocusEffect: (effect: () => void) => require('react').useEffect(effect, []),
}));
jest.mock('../../src/ui/hooks/useSupabase', () => {
    const repositories = {
        userRepo: { getUser: async () => mockUser },
        examRepo: { getExams: mockEmpty },
        weightRepo: { getWeightHistory: mockEmpty },
        weightGoalRepo: { getWeightGoals: mockEmpty },
        workoutRepo: { getWorkoutSessions: mockGetSessions, getWorkouts: mockGetWorkouts },
        mealRepo: { getMealPlanEntries: mockGetMealPlan },
        mealConsumptionRepo: { getMealConsumptions: mockEmpty },
        foodRepo: { getFoodItems: mockEmpty },
    };
    return { useRepositories: () => repositories };
});
jest.mock('../../src/ui/hooks/useAuth', () => ({ useAuth: () => ({ session: null, signOut: jest.fn() }) }));

const SettingsScreen = require('../(tabs)/settings').default;

it('builds the review prompt from the current plan and the latest sessions', async () => {
    const screen = render(<SettingsScreen />);
    await waitFor(() => screen.getByText('Gerar Prompt (Revisão)'));

    fireEvent.press(screen.getByText('Gerar Prompt (Revisão)'));

    const prompt = await waitFor(() => screen.getByText(/## Current Workout Plan/));
    const text = String(prompt.props.children);
    expect(text).toContain('— Musculação — Upper Body Strength');
    expect(text).toContain('1 set: 10 reps @ 67.5kg');
    expect(text).toContain('Musculação — Upper Body Strength — complete');
    expect(text).toContain('Café da Manhã: Aveia com frutas');
});
