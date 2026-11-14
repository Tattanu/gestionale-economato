import { describe, expect, it } from 'vitest';
import { criteriDaParametri, linkDocumenti, repartoCorrisponde, rigaCorrisponde } from '../../src/lib/dati/filtriDocumenti';

const riga = (x: Partial<Parameters<typeof rigaCorrisponde>[0]>) => ({
  tipo: 'spostamento', articolo_id: 'A', categoria_id: 'C', destinazione: 'pranzo', importo: null, vimporto: '5.00', provvisorio: 0, ...x,
});

describe('filtri sul contenuto dei documenti', () => {
  it('dal link del report ai criteri e ritorno', () => {
    const url = linkDocumenti({ dal: '2026-09-01', al: '2026-10-14', tipo: 'spostamento', dest: ['nessuna'] });
    expect(url).toBe('/magazzino?dal=2026-09-01&al=2026-10-14&tipo=spostamento&dest=nessuna');
    const c = criteriDaParametri(new URLSearchParams(url.split('?')[1]));
    expect(c.destinazioni).toEqual(['nessuna']);
  });

  it('speso non attribuito: solo righe di spostamento senza destinazione', () => {
    const c = criteriDaParametri(new URLSearchParams('dest=nessuna'));
    expect(rigaCorrisponde(riga({ destinazione: null }), c)).toBe(true);
    expect(rigaCorrisponde(riga({}), c)).toBe(false);
    expect(rigaCorrisponde(riga({ tipo: 'carico_manuale', destinazione: null }), c)).toBe(false);
  });

  it('costo pasto: più destinazioni; materiale di consumo comprende gli scarichi diretti', () => {
    const pasto = criteriDaParametri(new URLSearchParams('dest=colazione,pranzo,cena'));
    expect(rigaCorrisponde(riga({}), pasto)).toBe(true);
    expect(rigaCorrisponde(riga({ destinazione: 'ai_bar' }), pasto)).toBe(false);
    const consumo = criteriDaParametri(new URLSearchParams('dest=materiale_consumo'));
    expect(rigaCorrisponde(riga({ tipo: 'scarico_consumo', destinazione: 'materiale_consumo' }), consumo)).toBe(true);
  });

  it('valori provvisori: uscite senza valore del server o stimate, mai i carichi', () => {
    const c = criteriDaParametri(new URLSearchParams('provv=1'));
    expect(rigaCorrisponde(riga({ vimporto: null }), c)).toBe(true);
    expect(rigaCorrisponde(riga({ provvisorio: 1 }), c)).toBe(true);
    expect(rigaCorrisponde(riga({}), c)).toBe(false);
    expect(rigaCorrisponde(riga({ tipo: 'carico_manuale', importo: '3', vimporto: null }), c)).toBe(false);
  });

  it('categoria, articolo e reparto (anche scarico diretto)', () => {
    expect(rigaCorrisponde(riga({}), criteriDaParametri(new URLSearchParams('categoria=C&articolo=A')))).toBe(true);
    expect(rigaCorrisponde(riga({}), criteriDaParametri(new URLSearchParams('categoria=X')))).toBe(false);
    expect(repartoCorrisponde({ tipo: 'scarico_consumo', reparto_id: null }, 'diretto')).toBe(true);
    expect(repartoCorrisponde({ tipo: 'spostamento', reparto_id: 'R1' }, 'R1')).toBe(true);
    expect(repartoCorrisponde({ tipo: 'spostamento', reparto_id: 'R2' }, 'R1')).toBe(false);
  });
});
