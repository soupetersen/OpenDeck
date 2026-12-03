import { describe, expect, it } from 'vitest';
import { parseImportedDeckState } from '../src/utils/otdImport';

describe('Deck State Importer (OpenDeck & Legacy OTDState.json)', () => {
  it('imports native OpenDeck JSON export', () => {
    const json = JSON.stringify({
      version: 1,
      columns: [
        { id: 'c1', type: 'home-following', title: 'Seguindo', width: 420 },
        { id: 'c2', type: 'search', title: '#React', searchQuery: '#React', searchProduct: 'Latest' },
      ],
      settings: { theme: 'amoled' },
    });

    const res = parseImportedDeckState(json);
    expect(res.source).toBe('opendeck');
    expect(res.columns).toHaveLength(2);
    expect(res.columns[0].width).toBe(420);
    expect(res.settings?.theme).toBe('amoled');
  });

  it('migrates legacy OldTweetDeck OTDState.json columns seamlessly', () => {
    const legacy = JSON.stringify({
      columnIds: ['col1', 'col2', 'col3'],
      columns: {
        col1: { feeds: ['f1'] },
        col2: { feeds: ['f2'] },
        col3: { feeds: ['f3'] },
      },
      feeds: {
        f1: { type: 'home' },
        f2: { type: 'search', metadata: { query: 'typescript' } },
        f3: { type: 'list', metadata: { listId: '777', name: 'Tech News' } },
      },
      settings: { theme: 'dark' },
    });

    const res = parseImportedDeckState(legacy);
    expect(res.source).toBe('legacy-otd');
    expect(res.columns.map((c) => c.type)).toEqual(['home-following', 'search', 'list']);
    expect(res.columns[1].searchQuery).toBe('typescript');
    expect(res.columns[2].listId).toBe('777');
    expect(res.settings?.theme).toBe('dim');
  });
});
