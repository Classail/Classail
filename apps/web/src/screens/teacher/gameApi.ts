import type {
  CreateGameRequest,
  GameDetail,
  GameQuery,
  GameSummary,
  Paginated,
  UpdateGameRequest,
} from '@classail/contracts';
import { api } from '@classail/web-core/api';

// Gọi API trò chơi lớp học (F42, F43; docs/backend/rest-api.md mục Games).

export const listGames = (query: GameQuery = {}) =>
  api<Paginated<GameSummary>>('/games', {
    query: { pageSize: 100, ...query },
  });

export const createGame = (body: CreateGameRequest) =>
  api<GameDetail>('/games', { method: 'POST', body });

export const getGame = (gameId: string) => api<GameDetail>(`/games/${gameId}`);

export const updateGame = (gameId: string, body: UpdateGameRequest) =>
  api<GameDetail>(`/games/${gameId}`, { method: 'PATCH', body });

export const deleteGame = (gameId: string) =>
  api<void>(`/games/${gameId}`, { method: 'DELETE' });

export const putGameImage = (gameId: string, file: File) => {
  const form = new FormData();
  form.append('image', file);
  return api<GameDetail>(`/games/${gameId}/image`, {
    method: 'PUT',
    body: form,
  });
};

export const removeGameImage = (gameId: string) =>
  api<GameDetail>(`/games/${gameId}/image`, { method: 'DELETE' });
