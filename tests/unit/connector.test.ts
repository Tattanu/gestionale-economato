import { describe, expect, it, vi } from 'vitest';

// supabase finto: la seconda riga viene respinta (permesso negato), le altre accettate
const inviate: string[] = [];
vi.mock('../../src/lib/supabase', () => ({
  supabase: {
    from: (tabella: string) => ({
      upsert: async (r: { id: string }) => {
        inviate.push(`${tabella}:${r.id}`);
        if (r.id === 'rete') return { error: { code: '', message: 'TypeError: Failed to fetch' } };
        return { error: r.id === 'riga-2' ? { code: '42501', message: 'permesso negato' } : null };
      },
      update: () => ({ eq: async () => ({ error: null }) }),
    }),
    auth: { getSession: async () => ({ data: { session: null }, error: null }) },
  },
}));
vi.mock('../../src/lib/config', () => ({ config: { powersyncUrl: 'http://prova' } }));

const { SupabaseConnector } = await import('../../src/lib/powersync/connector');

describe('invio al server', () => {
  it('una riga respinta non blocca le altre: tutte inviate, la respinta registrata', async () => {
    const op = (table: string, id: string) => ({ op: 'PUT', table, id, opData: { quantita: '1' } });
    const complete = vi.fn();
    const execute = vi.fn();
    const database = {
      getNextCrudTransaction: async () => ({
        crud: [op('documenti', 'doc'), op('righe_documento', 'riga-1'), op('righe_documento', 'riga-2'), op('righe_documento', 'riga-3')],
        complete,
      }),
      execute,
    };
    await new SupabaseConnector().uploadData(database as never);

    expect(inviate).toEqual(['documenti:doc', 'righe_documento:riga-1', 'righe_documento:riga-2', 'righe_documento:riga-3']);
    expect(execute).toHaveBeenCalledTimes(1);
    expect(execute.mock.calls[0][1].slice(0, 3)).toEqual(['righe_documento', 'riga-2', 'PUT']);
    expect(execute.mock.calls[0][1][4]).toMatch(/^42501/);
    expect(complete).toHaveBeenCalledTimes(1);
  });

  it('cancellazione: mai consentita, registrata come respinta', async () => {
    inviate.length = 0;
    const complete = vi.fn();
    const execute = vi.fn();
    const database = {
      getNextCrudTransaction: async () => ({ crud: [{ op: 'DELETE', table: 'x', id: 'y' }], complete }),
      execute,
    };
    await new SupabaseConnector().uploadData(database as never);
    expect(execute).toHaveBeenCalledTimes(1);
    expect(complete).toHaveBeenCalledTimes(1);
  });

  it('errore temporaneo (rete): nessuna registrazione, la transazione resta da riprovare', async () => {
    const complete = vi.fn();
    const execute = vi.fn();
    const database = {
      getNextCrudTransaction: async () => ({ crud: [{ op: 'PUT', table: 'documenti', id: 'rete', opData: {} }], complete }),
      execute,
    };
    await expect(new SupabaseConnector().uploadData(database as never)).rejects.toBeTruthy();
    expect(execute).not.toHaveBeenCalled();
    expect(complete).not.toHaveBeenCalled();
  });
});
