import { Injectable } from '@nestjs/common';
import { AddressingTypeEnum, TriggerEventStatusEnum, TriggerRequestCategoryEnum } from '@novu/shared';

import { ProcessBulkTriggerCommand } from './process-bulk-trigger.command';

import { TriggerEventResponseDto } from '../../dtos';
import { ParseEventRequest } from '../parse-event-request/parse-event-request.usecase';
import { ParseEventRequestMulticastCommand } from '../parse-event-request/parse-event-request.command';

const DEFAULT_BULK_TRIGGER_CONCURRENCY = 10;

@Injectable()
export class ProcessBulkTrigger {
  constructor(private parseEventRequest: ParseEventRequest) {}

  async execute(command: ProcessBulkTriggerCommand) {
    const results: TriggerEventResponseDto[] = new Array(command.events.length);
    let nextIndex = 0;
    const workerCount = Math.min(DEFAULT_BULK_TRIGGER_CONCURRENCY, command.events.length);

    const runWorker = async () => {
      while (nextIndex < command.events.length) {
        const currentIndex = nextIndex++;
        results[currentIndex] = await this.processSingleEvent(command, command.events[currentIndex]);
      }
    };

    await Promise.all(Array.from({ length: workerCount }, () => runWorker()));

    return results;
  }

  private async processSingleEvent(
    command: ProcessBulkTriggerCommand,
    event: ProcessBulkTriggerCommand['events'][number]
  ): Promise<TriggerEventResponseDto> {
    try {
      return (await this.parseEventRequest.execute(
        ParseEventRequestMulticastCommand.create({
          userId: command.userId,
          environmentId: command.environmentId,
          organizationId: command.organizationId,
          identifier: event.name,
          payload: event.payload,
          overrides: event.overrides || {},
          to: event.to,
          actor: event.actor,
          tenant: event.tenant,
          transactionId: event.transactionId,
          addressingType: AddressingTypeEnum.MULTICAST,
          requestCategory: TriggerRequestCategoryEnum.BULK,
        })
      )) as unknown as TriggerEventResponseDto;
    } catch (e) {
      let error: string[];
      if (e.response?.message) {
        error = Array.isArray(e.response?.message) ? e.response?.message : [e.response?.message];
      } else {
        error = [e.message];
      }

      return {
        acknowledged: true,
        status: TriggerEventStatusEnum.ERROR,
        error,
      };
    }
  }
}
