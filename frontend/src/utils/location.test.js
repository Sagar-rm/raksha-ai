import { expect, it } from 'vitest';
import { locate } from './location';

it.each([[1, /permission denied/], [2, /unavailable/], [3, /timed out/]])('reports location error %i', async (code, message) => {
  navigator.geolocation.getCurrentPosition.mockImplementationOnce((_, fail) => fail({ code }));
  await expect(locate()).rejects.toThrow(message);
});

it('retains zero, accuracy, timestamp and unrounded coordinates on retry', async () => {
  navigator.geolocation.getCurrentPosition.mockImplementationOnce(success => success({
    coords: {latitude:0, longitude:75.123456789, accuracy:12}, timestamp:1000,
  }));
  expect(await locate()).toEqual({lat:0, lng:75.123456789, accuracy:12, source:'gps', confirmedAt:'1970-01-01T00:00:01.000Z'});
});
