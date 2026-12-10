import { TriggerEventStatusEnum } from '@novu/shared';
import { ProcessBulkTriggerCommand } from './process-bulk-trigger.command';
import { ProcessBulkTrigger } from './process-bulk-trigger.usecase';

describe('ProcessBulkTrigger', () => {
  const baseCommand = {
    userId: 'user-1',
    environmentId: 'env-1',
    organizationId: 'org-1',
  };

  it('preserves event order even when earlier events take longer', async () => {
    const parseEventRequest = {
      execute: jest.fn().mockImplementation(async (cmd: { identifier: string }) => {
        const delayMs = cmd.identifier === 'event-0' ? 30 : 5;
        await new Promise((resolve) => setTimeout(resolve, delayMs));

        return {
          acknowledged: true,
          status: TriggerEventStatusEnum.PROCESSED,
          transactionId: cmd.identifier,
        };
      }),
    };

    const useCase = new ProcessBulkTrigger(parseEventRequest as any);
    const command = ProcessBulkTriggerCommand.create({
      ...baseCommand,
      events: [
        { name: 'event-0', to: 'sub-0', payload: {} },
        { name: 'event-1', to: 'sub-1', payload: {} },
        { name: 'event-2', to: 'sub-2', payload: {} },
      ],
    });

    const results = await useCase.execute(command);

    expect(results.map((r) => r.transactionId)).toEqual(['event-0', 'event-1', 'event-2']);
  });

  it('isolates per-event errors without failing the batch', async () => {
    const parseEventRequest = {
      execute: jest.fn().mockImplementation(async (cmd: { identifier: string }) => {
        if (cmd.identifier === 'bad-event') {
          throw new Error('Invalid payload');
        }

        return {
          acknowledged: true,
          status: TriggerEventStatusEnum.PROCESSED,
          transactionId: cmd.identifier,
        };
      }),
    };

    const useCase = new ProcessBulkTrigger(parseEventRequest as any);
    const command = ProcessBulkTriggerCommand.create({
      ...baseCommand,
      events: [
        { name: 'good-1', to: 'sub-1', payload: {} },
        { name: 'bad-event', to: 'sub-2', payload: {} },
        { name: 'good-2', to: 'sub-3', payload: {} },
      ],
    });

    const results = await useCase.execute(command);

    expect(results[0].status).toBe(TriggerEventStatusEnum.PROCESSED);
    expect(results[1]).toEqual({
      acknowledged: true,
      status: TriggerEventStatusEnum.ERROR,
      error: ['Invalid payload'],
    });
    expect(results[2].status).toBe(TriggerEventStatusEnum.PROCESSED);
  });

  it('caps in-flight executions to the bounded concurrency limit', async () => {
    let activeCount = 0;
    let maxActiveCount = 0;

    const parseEventRequest = {
      execute: jest.fn().mockImplementation(async (cmd: { identifier: string }) => {
        activeCount += 1;
        maxActiveCount = Math.max(maxActiveCount, activeCount);
        await new Promise((resolve) => setTimeout(resolve, 10));
        activeCount -= 1;

        return {
          acknowledged: true,
          status: TriggerEventStatusEnum.PROCESSED,
          transactionId: cmd.identifier,
        };
      }),
    };

    const useCase = new ProcessBulkTrigger(parseEventRequest as any);
    const events = Array.from({ length: 25 }, (_, i) => ({
      name: `event-${i}`,
      to: `sub-${i}`,
      payload: {},
    }));

    const results = await useCase.execute(
      ProcessBulkTriggerCommand.create({
        ...baseCommand,
        events,
      })
    );

    expect(results).toHaveLength(25);
    expect(maxActiveCount).toBeLessThanOrEqual(10);
    expect(maxActiveCount).toBeGreaterThan(1);
  });
});
