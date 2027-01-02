import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { Alert, Platform } from 'react-native';

const mockReplace = jest.fn();
const mockSaveSession = jest.fn(async () => {});
const mockGetWorkout = jest.fn();
const mockTimerComplete = jest.fn();
const mockGetSessions = jest.fn<Promise<unknown[]>, []>(async () => []);
const mockDeleteSession = jest.fn(async () => {});
const mockSaveWorkout = jest.fn(async () => {});
const mockGetRoutineState = jest.fn<Promise<unknown>, []>();
jest.mock('../../src/adapters/createRoutineRepository', () => ({ createRoutineRepository: () => ({ getState: mockGetRoutineState }) }));
jest.mock('@expo/vector-icons', () => ({ MaterialIcons: () => null }));
jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('expo-router', () => ({
    router: { replace: (...args: unknown[]) => mockReplace(...args), back: jest.fn() },
    useLocalSearchParams: () => ({ id: 'workout-1' }),
}));
jest.mock('../../src/ui/hooks/useSupabase', () => ({ useRepositories: () => ({ workoutRepo: {
    getWorkoutById: mockGetWorkout, saveWorkout: mockSaveWorkout, saveWorkoutSession: mockSaveSession,
    getWorkoutSessions: mockGetSessions, deleteWorkoutSession: mockDeleteSession,
} }) }));
jest.mock('../../src/ui/components/WorkoutTimer', () => ({ WorkoutTimer: ({ onComplete }: { onComplete: () => void }) => { mockTimerComplete.mockImplementation(onComplete); return null; } }));
const ActiveWorkoutScreen = require('../workout/active').default;

const workout = { id: 'workout-1', name: 'Supino', type: 'Weightlifting', scheduledAt: null,
    createdAt: new Date('2026-09-25T10:00:00Z'), updatedAt: new Date('2026-09-25T10:00:00Z'),
    exercises: [{ id: 'exercise-1', name: 'Supino reto', sets: 1, repsPerSet: 10,
        weightKg: 20, durationSeconds: null, notes: null, orderIndex: 0 }],
};

beforeEach(() => { jest.clearAllMocks(); mockGetWorkout.mockResolvedValue(workout); mockGetSessions.mockResolvedValue([]); mockSaveSession.mockResolvedValue(undefined); mockGetRoutineState.mockResolvedValue({ active: null, pending: null }); });

it('records the one-set workout before showing Finish and never starts final rest', async () => {
    const screen = render(<ActiveWorkoutScreen />);
    await waitFor(() => screen.getByText(/^Concluir Série/));
    expect(screen.queryByText('Finalizar Treino')).toBeNull();
    fireEvent.press(screen.getByText(/^Concluir Série/));
    await waitFor(() => screen.getByText('Finalizar Treino'));
    expect(screen.queryByText('Pular Descanso')).toBeNull();
    expect(mockSaveSession).toHaveBeenCalledWith(expect.objectContaining({ sets: [expect.objectContaining({ setNumber: 1 })] }));
    fireEvent.press(screen.getByText('Finalizar Treino'));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/(tabs)/workout'));
});

it('leaves the same set executable after a failed save', async () => {
    mockSaveSession.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('network'));
    const screen = render(<ActiveWorkoutScreen />);
    await waitFor(() => screen.getByText(/^Concluir Série/));
    fireEvent.press(screen.getByText(/^Concluir Série/));
    await waitFor(() => screen.getByText(/^Erro ao registrar série/));
    expect(screen.queryByText('Finalizar Treino')).toBeNull();
    expect(screen.getByText(/^Concluir Série/)).toBeTruthy();
});

it('logs timed-set context when persistence fails', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-09-25T10:00:00Z'));
    const logError = jest.spyOn(console, 'error').mockImplementation(() => {});
    mockGetWorkout.mockResolvedValue({ ...workout, type: 'HIT', exercises: [{
        ...workout.exercises[0], repsPerSet: null, weightKg: null, durationSeconds: 45,
    }] });
    mockSaveSession.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('RPC failure'));
    const screen = render(<ActiveWorkoutScreen />);
    await waitFor(() => screen.getByText('Iniciar Série'));
    fireEvent.press(screen.getByText('Iniciar Série'));
    jest.setSystemTime(new Date('2026-09-25T10:00:45Z'));
    fireEvent.press(screen.getByText(/^Concluir Série/));

    await waitFor(() => screen.getByText(/^Erro ao registrar série/));
    expect(logError).toHaveBeenCalledWith('[workout] set completion failed', expect.objectContaining({
        workoutId: 'workout-1',
        sessionId: expect.any(String),
        exerciseId: 'exercise-1',
        setNumber: 1,
        timedExercise: true,
        prescribedDurationSeconds: 45,
        actualDurationSeconds: 45,
        error: expect.objectContaining({ message: 'RPC failure' }),
    }));
    logError.mockRestore();
    jest.useRealTimers();
});

it('records edited performed repetitions and load instead of the prescription', async () => {
    const screen = render(<ActiveWorkoutScreen />);
    await waitFor(() => screen.getByText(/^Concluir Série/));
    fireEvent.changeText(screen.getByDisplayValue('10'), '8');
    fireEvent.changeText(screen.getByDisplayValue('20'), '17,5');
    fireEvent.press(screen.getByText(/^Concluir Série/));
    await waitFor(() => expect(mockSaveSession).toHaveBeenCalledWith(expect.objectContaining({ sets: [expect.objectContaining({
        repsCompleted: 8, weightUsedKg: 17.5, prescribedReps: 10, prescribedWeightKg: 20,
    })] })));
});

it('shows the prescribed 60-second rest between sets and lets the user skip it', async () => {
    mockGetWorkout.mockResolvedValue({ ...workout, exercises: [{ ...workout.exercises[0], sets: 2 }] });
    const screen = render(<ActiveWorkoutScreen />);
    await waitFor(() => screen.getByText(/^Concluir Série/));
    expect(screen.getByText('Descanso 60s')).toBeTruthy();
    fireEvent.press(screen.getByText(/^Concluir Série/));
    await waitFor(() => screen.getByText('Pular Descanso'));
    fireEvent.press(screen.getByText('Pular Descanso'));
    await waitFor(() => screen.getByText('Série 2'));
    expect(screen.queryByText('Finalizar Treino')).toBeNull();
});

it('allows a zero-second rest override without changing the workout prescription', async () => {
    mockGetWorkout.mockResolvedValue({ ...workout, exercises: [{ ...workout.exercises[0], sets: 2, restSecondsBetweenSets: 20 }] });
    const screen = render(<ActiveWorkoutScreen />);
    await waitFor(() => screen.getByText('Descanso 20s'));
    fireEvent.press(screen.getByLabelText('Diminuir descanso em 15 segundos'));
    fireEvent.press(screen.getByLabelText('Diminuir descanso em 15 segundos'));
    expect(screen.getByText('Descanso 0s')).toBeTruthy();
    fireEvent.press(screen.getByText(/^Concluir Série/));
    await waitFor(() => screen.getByText('Série 2'));
    expect(mockGetWorkout).toHaveBeenCalled();
});

it('inherits the between-set rest for a transition and honours an explicit zero override', async () => {
    mockGetWorkout.mockResolvedValue({ ...workout, exercises: [
        { ...workout.exercises[0], sets: 1, restSecondsBetweenSets: 20, restSecondsBeforeNextExercise: 0 },
        { ...workout.exercises[0], id: 'exercise-2', name: 'Flexão', sets: 1 },
    ] });
    const screen = render(<ActiveWorkoutScreen />);
    await waitFor(() => screen.getByText(/^Concluir Série/));
    expect(screen.getByText('Descanso 0s')).toBeTruthy();
    fireEvent.press(screen.getByText(/^Concluir Série/));
    await waitFor(() => screen.getByText('Flexão'));
    expect(screen.queryByText('Pular Descanso')).toBeNull();
});

it('does not create a duplicate set when completion is pressed rapidly twice', async () => {
    let releaseSave = () => {};
    const waiting = new Promise<void>((resolve) => { releaseSave = resolve; });
    mockSaveSession.mockResolvedValueOnce(undefined).mockImplementationOnce(() => waiting);
    const screen = render(<ActiveWorkoutScreen />);
    await waitFor(() => screen.getByText(/^Concluir Série/));
    fireEvent.press(screen.getByText(/^Concluir Série/));
    fireEvent.press(screen.getByText(/^Concluir Série/));
    releaseSave();
    await waitFor(() => screen.getByText('Finalizar Treino'));
    expect(mockSaveSession).toHaveBeenCalledTimes(2);
});

it('records one timed HIT set with elapsed performed time when ended early', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-09-25T10:00:00Z'));
    mockGetWorkout.mockResolvedValue({ ...workout, type: 'HIT', exercises: [{ ...workout.exercises[0], sets: 1, repsPerSet: null, weightKg: null, durationSeconds: 1500 }] });
    const screen = render(<ActiveWorkoutScreen />);
    await waitFor(() => screen.getByText('Iniciar Série'));
    fireEvent.press(screen.getByText('Iniciar Série'));
    jest.setSystemTime(new Date('2026-09-25T10:23:30Z'));
    fireEvent.press(screen.getByText(/^Concluir Série/));
    await waitFor(() => expect(mockSaveSession).toHaveBeenCalledWith(expect.objectContaining({ sets: [expect.objectContaining({
        durationSeconds: 1410, repsCompleted: 0, weightUsedKg: null,
    })] })));
    jest.useRealTimers();
});

async function recordTimedSet(exercise: object, weightInput?: string) {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-09-25T10:00:00Z'));
    mockGetWorkout.mockResolvedValue({ ...workout, exercises: [{ ...workout.exercises[0], sets: 1, ...exercise }] });
    const screen = render(<ActiveWorkoutScreen />);
    await waitFor(() => screen.getByText('Iniciar Série'));
    if (weightInput !== undefined) fireEvent.changeText(screen.getByLabelText('Carga realizada em kg'), weightInput);
    fireEvent.press(screen.getByText('Iniciar Série'));
    jest.setSystemTime(new Date('2026-09-25T10:00:30Z'));
    fireEvent.press(screen.getByText(/^Concluir Série/));
    return screen;
}

it('records a bodyweight timed set (wall sit without load) with null weight and no error', async () => {
    const screen = await recordTimedSet({ repsPerSet: null, weightKg: null, durationSeconds: 45 });
    expect(screen.getByText('CARGA (opcional, kg)')).toBeTruthy();
    await waitFor(() => expect(mockSaveSession).toHaveBeenCalledWith(expect.objectContaining({ sets: [expect.objectContaining({
        durationSeconds: 30, repsCompleted: 0, weightUsedKg: null,
    })] })));
    expect(screen.queryByText(/^Erro ao registrar série/)).toBeNull();
    jest.useRealTimers();
});

it('records a loaded timed set (plank holding a 3 kg plate) typed by the user', async () => {
    const screen = await recordTimedSet({ repsPerSet: null, weightKg: null, durationSeconds: 45 }, '3');
    await waitFor(() => expect(mockSaveSession).toHaveBeenCalledWith(expect.objectContaining({ sets: [expect.objectContaining({
        durationSeconds: 30, repsCompleted: 0, weightUsedKg: 3,
    })] })));
    expect(screen.queryByText(/^Erro ao registrar série/)).toBeNull();
    jest.useRealTimers();
});

it('prefills prescribed load on a timed set, forces reps to 0 and allows removing the load', async () => {
    const screen = await recordTimedSet({ repsPerSet: 10, weightKg: 3, durationSeconds: 45 });
    expect(screen.queryByLabelText('Repetições realizadas')).toBeNull();
    await waitFor(() => expect(mockSaveSession).toHaveBeenCalledWith(expect.objectContaining({ sets: [expect.objectContaining({
        durationSeconds: 30, repsCompleted: 0, weightUsedKg: 3,
    })] })));
    jest.useRealTimers();
    mockSaveSession.mockClear();
    const cleared = await recordTimedSet({ repsPerSet: 10, weightKg: 3, durationSeconds: 45 }, '');
    await waitFor(() => expect(mockSaveSession).toHaveBeenCalledWith(expect.objectContaining({ sets: [expect.objectContaining({ repsCompleted: 0, weightUsedKg: null })] })));
    expect(cleared.queryByText(/^Erro ao registrar série/)).toBeNull();
    jest.useRealTimers();
});

it('records only the expired timed set and waits for a user action after elapsed rest', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-09-25T10:00:00Z'));
    mockGetWorkout.mockResolvedValue({ ...workout, type: 'HIT', exercises: [{ ...workout.exercises[0], sets: 2, repsPerSet: null, weightKg: null, durationSeconds: 45 }] });
    const screen = render(<ActiveWorkoutScreen />);
    await waitFor(() => screen.getByText('Iniciar Série'));
    fireEvent.press(screen.getByText('Iniciar Série'));
    jest.setSystemTime(new Date('2026-09-25T10:02:00Z'));
    fireEvent.press(screen.getByText(/^Concluir Série/));
    await waitFor(() => screen.getByText('Continuar após descanso'));
    expect(mockSaveSession).toHaveBeenCalledWith(expect.objectContaining({ sets: [expect.objectContaining({ durationSeconds: 45, setNumber: 1 })] }));
    expect(mockSaveSession).toHaveBeenCalledTimes(2);
    expect(screen.queryByText('Série 2')).toBeNull();
    fireEvent.press(screen.getByText('Continuar após descanso'));
    await waitFor(() => screen.getByText('Série 2'));
    expect(screen.getByText('Iniciar Série')).toBeTruthy();
    jest.useRealTimers();
});

it('records the expired timed set once and shows elapsed rest rather than auto-starting another set', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-09-25T10:00:00Z'));
    mockGetWorkout.mockResolvedValue({ ...workout, type: 'HIT', exercises: [{ ...workout.exercises[0], sets: 2, repsPerSet: null, weightKg: null, durationSeconds: 45 }] });
    const screen = render(<ActiveWorkoutScreen />);
    await waitFor(() => screen.getByText('Iniciar Série'));
    fireEvent.press(screen.getByText('Iniciar Série'));
    jest.setSystemTime(new Date('2026-09-25T10:01:15Z'));
    await mockTimerComplete();
    await waitFor(() => screen.getByText('Pular Descanso'));
    expect(mockSaveSession).toHaveBeenCalledWith(expect.objectContaining({ sets: [expect.objectContaining({ durationSeconds: 45 })] }));
    expect(screen.queryByText('Série 2')).toBeNull();
    jest.useRealTimers();
});

it('can save recorded work as partial without finishing the missing set', async () => {
    mockGetWorkout.mockResolvedValue({ ...workout, exercises: [{ ...workout.exercises[0], sets: 2 }] });
    const screen = render(<ActiveWorkoutScreen />);
    await waitFor(() => screen.getByText(/^Concluir Série/));
    fireEvent.press(screen.getByText(/^Concluir Série/));
    await waitFor(() => screen.getByText('Pular Descanso'));
    fireEvent.press(screen.getByText('Salvar parcial'));
    await waitFor(() => expect(mockSaveSession).toHaveBeenCalledWith(expect.objectContaining({ status: 'partial', sets: [expect.objectContaining({ setNumber: 1 })] })));
});

it('offers the existing unfinished session to resume rather than starting another one', async () => {
    mockGetSessions.mockResolvedValue([{ id: 'existing-session', workoutId: 'workout-1', startedAt: new Date(), finishedAt: null, sets: [] }]);
    const screen = render(<ActiveWorkoutScreen />);
    await waitFor(() => screen.getByText('Retomar treino'));
    expect(mockSaveSession).not.toHaveBeenCalled();
    fireEvent.press(screen.getByText('Retomar treino'));
    await waitFor(() => screen.getByText(/^Concluir Série/));
});

it('resumes at the first unrecorded set instead of recording a duplicate', async () => {
    mockGetWorkout.mockResolvedValue({ ...workout, exercises: [{ ...workout.exercises[0], sets: 2 }] });
    mockGetSessions.mockResolvedValue([{ id: 'existing-session', workoutId: 'workout-1', startedAt: new Date(), finishedAt: null,
        sets: [{ id: 'set-1', exerciseId: 'exercise-1', setNumber: 1, repsCompleted: 10,
            weightUsedKg: 20, completedAt: new Date() }] }]);
    const screen = render(<ActiveWorkoutScreen />);
    await waitFor(() => screen.getByText('Retomar treino'));
    fireEvent.press(screen.getByText('Retomar treino'));
    await waitFor(() => screen.getByText('Série 2'));
    fireEvent.press(screen.getByText(/^Concluir Série/));
    await waitFor(() => expect(mockSaveSession).toHaveBeenCalledWith(expect.objectContaining({ sets: [
        expect.objectContaining({ setNumber: 1 }), expect.objectContaining({ setNumber: 2 }),
    ] })));
});

it('persists exactly two sets across two exercises without requiring final rest', async () => {
    mockGetWorkout.mockResolvedValue({ ...workout, exercises: [
        { ...workout.exercises[0], restSecondsBeforeNextExercise: 0 },
        { ...workout.exercises[0], id: 'exercise-2', name: 'Flexão', restSecondsBeforeNextExercise: 0 },
    ] });
    const screen = render(<ActiveWorkoutScreen />);
    await waitFor(() => screen.getByText(/^Concluir Série/));
    fireEvent.press(screen.getByText(/^Concluir Série/));
    await waitFor(() => screen.getByText('Flexão'));
    fireEvent.press(screen.getByText(/^Concluir Série/));
    await waitFor(() => screen.getByText('Finalizar Treino'));
    expect(mockSaveSession).toHaveBeenLastCalledWith(expect.objectContaining({ sets: [
        expect.objectContaining({ exerciseId: 'exercise-1', setNumber: 1 }),
        expect.objectContaining({ exerciseId: 'exercise-2', setNumber: 1 }),
    ] }));
});

it('finishes a resumed session whose final set was already recorded without recording it twice', async () => {
    mockGetSessions.mockResolvedValue([{ id: 'existing-session', workoutId: 'workout-1', startedAt: new Date(), finishedAt: null,
        sets: [{ id: 'set-1', exerciseId: 'exercise-1', setNumber: 1, repsCompleted: 10,
            weightUsedKg: 20, completedAt: new Date() }] }]);
    const screen = render(<ActiveWorkoutScreen />);
    await waitFor(() => screen.getByText('Retomar treino'));
    fireEvent.press(screen.getByText('Retomar treino'));
    await waitFor(() => screen.getByText('Finalizar Treino'));
    expect(screen.queryByText(/^Concluir Série/)).toBeNull();
    fireEvent.press(screen.getByText('Finalizar Treino'));
    await waitFor(() => expect(mockSaveSession).toHaveBeenCalledWith(expect.objectContaining({ sets: [expect.objectContaining({ id: 'set-1' })] })));
});

it('requires explicit confirmation to discard a session', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const screen = render(<ActiveWorkoutScreen />);
    await waitFor(() => screen.getByText(/^Concluir Série/));
    fireEvent.press(screen.getByLabelText('Voltar'));
    fireEvent.press(screen.getByText('Descartar'));
    expect(alert).toHaveBeenCalledWith('Descartar treino?', expect.any(String), expect.any(Array));
    expect(mockReplace).not.toHaveBeenCalled();
    expect(mockDeleteSession).not.toHaveBeenCalled();
    alert.mockRestore();
});

it('discards the session on web after the browser confirmation', async () => {
    const platform = jest.replaceProperty(Platform, 'OS', 'web');
    const confirm = jest.fn(() => true);
    Object.assign(window, { confirm });
    const screen = render(<ActiveWorkoutScreen />);
    await waitFor(() => screen.getByText(/^Concluir Série/));
    fireEvent.press(screen.getByLabelText('Voltar'));
    fireEvent.press(screen.getByText('Descartar'));

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/(tabs)/workout'));
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('Descartar treino?'));
    expect(mockDeleteSession).toHaveBeenCalledTimes(1);
    platform.restore();
});

it('corrects the performed time of a recorded timed set without adding another set', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-09-25T10:00:00Z'));
    mockGetWorkout.mockResolvedValue({ ...workout, type: 'HIT', exercises: [{ ...workout.exercises[0], sets: 1, repsPerSet: null, weightKg: null, durationSeconds: 1200 }] });
    const screen = render(<ActiveWorkoutScreen />);
    await waitFor(() => screen.getByText('Iniciar Série'));
    fireEvent.press(screen.getByText('Iniciar Série'));
    jest.setSystemTime(new Date('2026-09-25T10:18:00Z'));
    fireEvent.press(screen.getByText(/^Concluir Série/));
    await waitFor(() => screen.getByText('Finalizar Treino'));
    fireEvent.changeText(screen.getByDisplayValue('1080'), '1040');
    fireEvent.press(screen.getByText('Corrigir série'));
    await waitFor(() => expect(mockSaveSession).toHaveBeenCalledWith(expect.objectContaining({ sets: [expect.objectContaining({ durationSeconds: 1040 })] })));
    jest.useRealTimers();
});

it('does not finish a session with zero exercises', async () => {
    mockGetWorkout.mockResolvedValue({ ...workout, exercises: [] });
    const screen = render(<ActiveWorkoutScreen />);
    await waitFor(() => screen.getByText('Supino'));
    expect(screen.queryByText('Finalizar Treino')).toBeNull();
});

it('does not navigate away when saving a partial workout fails', async () => {
    mockGetWorkout.mockResolvedValue({ ...workout, exercises: [{ ...workout.exercises[0], sets: 2 }] });
    mockSaveSession.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('network'));
    const screen = render(<ActiveWorkoutScreen />);
    await waitFor(() => screen.getByText('Salvar parcial'));
    fireEvent.press(screen.getByText('Salvar parcial'));
    await waitFor(() => screen.getByText('Erro ao salvar sessão parcial'));
    expect(mockReplace).not.toHaveBeenCalled();
    expect(screen.getByText('Salvar parcial')).toBeTruthy();
});

it('does not navigate away when finishing fails and can retry with the recorded final set', async () => {
    mockSaveSession.mockResolvedValueOnce(undefined).mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('network'));
    const screen = render(<ActiveWorkoutScreen />);
    await waitFor(() => screen.getByText(/^Concluir Série/));
    fireEvent.press(screen.getByText(/^Concluir Série/));
    await waitFor(() => screen.getByText('Finalizar Treino'));
    fireEvent.press(screen.getByText('Finalizar Treino'));
    await waitFor(() => screen.getByText('Erro ao finalizar treino'));
    expect(mockReplace).not.toHaveBeenCalled();
    expect(screen.getByText('Finalizar Treino')).toBeTruthy();
    fireEvent.press(screen.getByText('Finalizar Treino'));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/(tabs)/workout'));
    expect(mockSaveSession).toHaveBeenLastCalledWith(expect.objectContaining({ sets: [expect.objectContaining({ setNumber: 1 })] }));
});

describe('cockpit layout', () => {
    const twoExercises = { ...workout, name: 'Hipertrofia A', exercises: [
        { ...workout.exercises[0], sets: 2 },
        { ...workout.exercises[0], id: 'exercise-2', name: 'Flexão', sets: 1, weightKg: null, orderIndex: 1 },
    ] };

    it('shows session progress, the set target and the exercise queue states', async () => {
        mockGetWorkout.mockResolvedValue(twoExercises);
        const screen = render(<ActiveWorkoutScreen />);
        await waitFor(() => screen.getByText('Treino em Andamento'));
        expect(screen.getByText('Exercício 1 de 2')).toBeTruthy();
        expect(screen.getByText('Progresso: 0%')).toBeTruthy();
        expect(screen.getByText('Série 1 de 3')).toBeTruthy();
        expect(screen.getByText('10 reps com 20 kg')).toBeTruthy();
        expect(screen.getByText('Fila da Sessão')).toBeTruthy();
        expect(screen.getByText('ATUAL')).toBeTruthy();
        expect(screen.getByText('A seguir')).toBeTruthy();
        expect(screen.getByText('Hipertrofia A')).toBeTruthy();
    });

    it('advances the progress after recording a set', async () => {
        mockGetWorkout.mockResolvedValue(twoExercises);
        const screen = render(<ActiveWorkoutScreen />);
        await waitFor(() => screen.getByText(/^Concluir Série 1 de 2/));
        fireEvent.press(screen.getByText(/^Concluir Série 1 de 2/));
        await waitFor(() => screen.getByText('Progresso: 33%'));
        expect(screen.getByText('Série 2 de 3')).toBeTruthy();
    });

    it('steps load and repetitions with the big buttons and records the stepped values', async () => {
        const screen = render(<ActiveWorkoutScreen />);
        await waitFor(() => screen.getByText(/^Concluir Série/));
        fireEvent.press(screen.getByLabelText('Aumentar carga'));
        fireEvent.press(screen.getByLabelText('Diminuir repetições'));
        expect(screen.getByDisplayValue('21')).toBeTruthy();
        expect(screen.getByDisplayValue('9')).toBeTruthy();
        fireEvent.press(screen.getByText(/^Concluir Série/));
        await waitFor(() => expect(mockSaveSession).toHaveBeenCalledWith(expect.objectContaining({
            sets: [expect.objectContaining({ repsCompleted: 9, weightUsedKg: 21 })],
        })));
    });

    it('never steps the load below zero', async () => {
        mockGetWorkout.mockResolvedValue({ ...workout, exercises: [{ ...workout.exercises[0], weightKg: null }] });
        const screen = render(<ActiveWorkoutScreen />);
        await waitFor(() => screen.getByText(/^Concluir Série/));
        fireEvent.press(screen.getByLabelText('Diminuir carga'));
        expect(screen.queryByDisplayValue('-1')).toBeNull();
    });

    it('toggles the keep-screen-awake preference', async () => {
        const screen = render(<ActiveWorkoutScreen />);
        await waitFor(() => screen.getByText('Tela Ativa'));
        fireEvent.press(screen.getByLabelText('Manter tela ativa'));
        expect(screen.getByText('Tela Padrão')).toBeTruthy();
    });

    it('shows the elapsed session clock from the session start', async () => {
        jest.useFakeTimers();
        jest.setSystemTime(new Date('2026-09-25T10:00:00Z'));
        const screen = render(<ActiveWorkoutScreen />);
        await waitFor(() => screen.getAllByText('00:00'));
        act(() => { jest.advanceTimersByTime(65_000); });
        expect(screen.getByText('01:05')).toBeTruthy();
        jest.useRealTimers();
    });

    it('keeps the partial save under the queue and reveals resume and discard from Voltar', async () => {
        const screen = render(<ActiveWorkoutScreen />);
        await waitFor(() => screen.getByText('Salvar parcial'));
        expect(screen.queryByText('Descartar')).toBeNull();
        fireEvent.press(screen.getByLabelText('Voltar'));
        expect(screen.getByText('Retomar')).toBeTruthy();
        expect(screen.getByText('Descartar')).toBeTruthy();
        fireEvent.press(screen.getByText('Retomar'));
        expect(screen.queryByText('Descartar')).toBeNull();
    });
});

it('starts a workout that only exists in the routine, listing it before recording the session', async () => {
    mockGetWorkout.mockResolvedValue(null);
    mockGetRoutineState.mockResolvedValue({ active: { workouts: [workout] }, pending: null });

    const screen = render(<ActiveWorkoutScreen />);

    await waitFor(() => screen.getByText(/^Concluir Série/));
    expect(mockSaveWorkout).toHaveBeenCalledWith(workout);
    expect(mockSaveWorkout.mock.invocationCallOrder[0]).toBeLessThan(mockSaveSession.mock.invocationCallOrder[0]);
});

it('still starts a listed workout when the routine cannot be loaded', async () => {
    const logWarning = jest.spyOn(console, 'warn').mockImplementation(() => {});
    mockGetRoutineState.mockRejectedValue(new Error('network'));

    const screen = render(<ActiveWorkoutScreen />);

    await waitFor(() => screen.getByText(/^Concluir Série/));
    expect(logWarning).toHaveBeenCalled();
    logWarning.mockRestore();
});
