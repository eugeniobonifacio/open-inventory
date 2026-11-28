import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type {
  ConsumePlan,
  Item,
  MovementList,
  Project,
  ProjectSummary,
  TreeNode,
} from '@open-inventory/shared';
import { call, makeApp, type App } from './helpers.js';

describe('progetti e distinta base', () => {
  let app: App;
  let cassetto: TreeNode;
  let scatola: TreeNode;
  let led: Item;
  let res: Item;
  let p: Project;

  const item = async (body: Record<string, unknown>) =>
    (await call<Item>(app, 'POST', '/api/items', { initialReason: 'iniziale', ...body })).body;
  const addLine = (projectId: number, body: Record<string, unknown>) =>
    call<Project>(app, 'POST', `/api/projects/${projectId}/lines`, body);

  beforeEach(async () => {
    app = await makeApp();
    cassetto = (
      await call<TreeNode>(app, 'POST', '/api/locations/ensure-path', { path: ['Lab', 'Cassetto'] })
    ).body;
    scatola = (
      await call<TreeNode>(app, 'POST', '/api/locations/ensure-path', {
        path: ['Garage', 'Scatola'],
      })
    ).body;
    led = await item({ name: 'LED', locationId: cassetto.id, initialQuantity: 5 });
    res = await item({ name: 'Resistenza', locationId: cassetto.id, initialQuantity: 10 });
    // Altri LED in un'altra ubicazione.
    await call(app, 'POST', `/api/items/${led.id}/movements`, {
      type: 'in',
      quantity: 4,
      locationId: scatola.id,
      note: 'x',
    });
    p = (await call<Project>(app, 'POST', '/api/projects', { name: 'Semaforo' })).body;
  });
  afterEach(() => app.close());

  it('distinta: righe, esemplari costruibili, costo stimato', async () => {
    const lcsc = (await call<{ id: number }>(app, 'POST', '/api/suppliers', { name: 'LCSC' })).body;
    await call(app, 'POST', `/api/items/${res.id}/movements`, {
      type: 'in',
      quantity: 10,
      note: 'ordine',
      supplierId: lcsc.id,
      unitPrice: 0.02,
    });
    await addLine(p.id, { itemId: led.id, quantity: 3, note: 'D1, D2, D3' });
    const full = (await addLine(p.id, { itemId: res.id, quantity: 3 })).body;
    // LED 9 → 3 esemplari; Resistenze 20 → 6: costruibili 3.
    expect(full.lines.map((l) => [l.item.name, l.quantity, l.buildable])).toEqual([
      ['LED', 3, 3],
      ['Resistenza', 3, 6],
    ]);
    expect(full.buildable).toBe(3);
    expect(full.cost).toEqual({ perBuild: 0.06, missingPrices: 1 });
    expect(full.lines[0]!.note).toBe('D1, D2, D3');

    const list = (await call<ProjectSummary[]>(app, 'GET', '/api/projects')).body;
    expect(list).toMatchObject([{ name: 'Semaforo', lineCount: 2, buildable: 3 }]);
  });

  it('un componente compare una sola volta; modifica e rimozione righe', async () => {
    const r1 = await addLine(p.id, { itemId: led.id, quantity: 1 });
    expect((await addLine(p.id, { itemId: led.id, quantity: 2 })).status).toBe(409);
    const lineId = r1.body.lines[0]!.id;
    const upd = await call<Project>(app, 'PUT', `/api/projects/${p.id}/lines/${lineId}`, {
      quantity: 2,
      note: 'D1-D2',
    });
    expect(upd.body.lines[0]).toMatchObject({ quantity: 2, note: 'D1-D2' });
    const del = await call<Project>(app, 'DELETE', `/api/projects/${p.id}/lines/${lineId}`);
    expect(del.body).toMatchObject({ lines: [], buildable: null });
  });

  it("anteprima: prima l'ubicazione principale, poi le altre; segnala cosa manca", async () => {
    await addLine(p.id, { itemId: led.id, quantity: 3 });
    await addLine(p.id, { itemId: res.id, quantity: 2 });
    const plan = (await call<ConsumePlan>(app, 'GET', `/api/projects/${p.id}/plan?builds=2`)).body;
    expect(plan.feasible).toBe(true);
    const ledLine = plan.lines.find((l) => l.item.name === 'LED')!;
    expect(ledLine.takes.map((t) => [t.location?.id, t.quantity])).toEqual([
      [cassetto.id, 5],
      [scatola.id, 1],
    ]);
    const tooMany = (await call<ConsumePlan>(app, 'GET', `/api/projects/${p.id}/plan?builds=4`))
      .body;
    expect(tooMany.feasible).toBe(false);
    expect(tooMany.lines.find((l) => l.item.name === 'LED')!.missing).toBe(3);
  });

  it('preleva: tutto o niente, movimenti collegati al progetto e filtrabili', async () => {
    await addLine(p.id, { itemId: led.id, quantity: 3 });
    await addLine(p.id, { itemId: res.id, quantity: 2 });

    const fail = await call(app, 'POST', `/api/projects/${p.id}/consume`, {
      builds: 4,
      note: 'Semaforo',
    });
    expect(fail.status).toBe(409);
    expect((await call<Item>(app, 'GET', `/api/items/${led.id}`)).body.stock).toBe(9); // niente prelevato

    const ok = await call<{ movements: number; project: Project }>(
      app,
      'POST',
      `/api/projects/${p.id}/consume`,
      {
        builds: 2,
        note: 'Progetto Semaforo',
        date: '2026-11-20',
      },
    );
    expect(ok.status).toBe(200);
    expect(ok.body.movements).toBe(3); // LED da due ubicazioni + resistenze
    expect(ok.body.project.buildable).toBe(1);
    expect((await call<Item>(app, 'GET', `/api/items/${led.id}`)).body.stock).toBe(3);

    const mv = (await call<MovementList>(app, 'GET', `/api/movements?projectId=${p.id}`)).body;
    expect(mv.total).toBe(3);
    expect(mv.movements[0]).toMatchObject({
      type: 'out',
      note: 'Progetto Semaforo',
      date: '2026-11-20',
      project: { name: 'Semaforo' },
    });
  });

  it('il motivo è obbligatorio e la distinta non può essere vuota', async () => {
    expect(
      (await call(app, 'POST', `/api/projects/${p.id}/consume`, { builds: 1, note: 'x' })).status,
    ).toBe(400);
    await addLine(p.id, { itemId: led.id, quantity: 1 });
    expect((await call(app, 'POST', `/api/projects/${p.id}/consume`, { builds: 1 })).status).toBe(
      400,
    );
  });

  it('un componente in una distinta non si elimina; eliminando il progetto i prelievi restano', async () => {
    await addLine(p.id, { itemId: led.id, quantity: 1 });
    expect((await call(app, 'DELETE', `/api/items/${led.id}`)).status).toBe(409);
    await call(app, 'POST', `/api/projects/${p.id}/consume`, { builds: 1, note: 'x' });
    expect((await call(app, 'DELETE', `/api/projects/${p.id}`)).status).toBe(204);
    const mv = (await call<MovementList>(app, 'GET', `/api/items/${led.id}/movements`)).body;
    expect(mv.movements[0]).toMatchObject({ type: 'out', project: null });
    expect((await call(app, 'DELETE', `/api/items/${led.id}`)).status).toBe(204);
  });

  it('nomi progetto unici e stato valido', async () => {
    expect((await call(app, 'POST', '/api/projects', { name: 'semaforo' })).status).toBe(409);
    expect((await call(app, 'POST', '/api/projects', { name: 'X', status: 'boh' })).status).toBe(
      400,
    );
    const done = await call<Project>(app, 'PUT', `/api/projects/${p.id}`, {
      name: 'Semaforo',
      status: 'done',
    });
    expect(done.body.status).toBe('done');
  });
});
