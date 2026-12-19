import type { SimulatedExecution, SimulationMode } from '../../shared/paper-contract';

/** Dispatches only to a server-injected simulator, never to a user-selected destination. */
export class SimulationOrderService<Context, Intent, Result> {
  constructor(mode: SimulationMode, private readonly engine: SimulatedExecution<Context, Intent, Result>) {
    if ((mode !== 'paper' && mode !== 'binance-demo') || mode !== engine.mode) {
      throw new Error('Configured simulation engine mismatch');
    }
  }
  place(context: Context, intent: Intent): Promise<Result> {
    return this.engine.place(context, intent);
  }
}
