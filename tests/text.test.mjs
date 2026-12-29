import { test } from 'node:test';
import assert from 'node:assert/strict';

// Mesma lógica de src/utils/text.ts (normalização da busca e selos).
const normalize = (s) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

test('busca tolera acentos', () => {
  assert.equal(normalize('Grêmio São Paulo Timão'), 'gremio sao paulo timao');
});

test('horário de Brasília formatado a partir de ISO com offset', () => {
  const fmt = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });
  assert.equal(fmt.format(new Date('2027-01-20T00:30:00Z')), '21:30');
  assert.equal(fmt.format(new Date('2027-01-20T20:00:00+01:00')), '16:00');
});
