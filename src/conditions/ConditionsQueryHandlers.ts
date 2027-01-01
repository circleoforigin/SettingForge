import type {
  HostRequestMessage,
} from '../events/HostMessage';

import {
  hostEventBroker,
} from '../events/HostEventBroker';

import {
  conditionsService,
} from './ConditionsService';

type RegisterRequestHandler = (
  type: string,
  handler: (
    message: HostRequestMessage
  ) => Promise<unknown>
) => () => void;

interface ConditionsSubjectPayload
{
  subjectId: string;
}

function getSubjectId(
  message: HostRequestMessage
): string
{
  const payload =
    message.payload as
      Partial<ConditionsSubjectPayload>
      | undefined;

  if (
    typeof payload?.subjectId !== 'string' ||
    !payload.subjectId.trim()
  )
  {
    throw new Error(
      `${message.type} received an invalid subject ID.`
    );
  }

  return payload.subjectId;
}

export function registerConditionsQueryHandlers(
  registerRequestHandler: RegisterRequestHandler
): () => void
{
  const monitoringRequests =
    new Map<string, Map<string, () => void>>();

  const unregisterMonitorSubject =
    registerRequestHandler(
      'Conditions.MonitorSubject',
      async (message) =>
      {
        const subjectId = getSubjectId(message);
        const sourceId = message.sourceModuleId;

        let subjects =
          monitoringRequests.get(sourceId);

        if (!subjects)
        {
          subjects = new Map();

          monitoringRequests.set(
            sourceId,
            subjects
          );
        }

        if (!subjects.has(subjectId))
        {
          subjects.set(
            subjectId,
            conditionsService.monitorSubject(subjectId)
          );
        }

        return {
          subjectId,
          monitored: true,
        };
      }
    );

  const unregisterUnmonitorSubject =
    registerRequestHandler(
      'Conditions.UnmonitorSubject',
      async (message) =>
      {
        const subjectId = getSubjectId(message);
        const sourceId = message.sourceModuleId;

        const subjects =
          monitoringRequests.get(sourceId);

        subjects?.get(subjectId)?.();
        subjects?.delete(subjectId);

        if (subjects?.size === 0)
        {
          monitoringRequests.delete(sourceId);
        }

        return {
          subjectId,
          monitored:
            conditionsService.isMonitored(subjectId),
        };
      }
    );

  const unregisterGetSnapshot =
    registerRequestHandler(
      'Conditions.GetSnapshot',
      async (message) =>
      {
        const subjectId = getSubjectId(message);

        return conditionsService.getSnapshot(
          subjectId
        );
      }
    );

  const unsubscribeConditions =
    conditionsService.subscribe(
      (event) =>
      {
        const type =
          event.type === 'conditionsChanged'
            ? 'Conditions.ConditionsChanged'
            : 'Conditions.EffectsChanged';

        hostEventBroker.broadcast(
          type,
          {
            subjectId: event.subjectId,
            previous: event.previous,
            current: event.current,
          }
        );
      }
    );

  return () =>
  {
    unsubscribeConditions();

    unregisterMonitorSubject();
    unregisterUnmonitorSubject();
    unregisterGetSnapshot();

    for (
      const subjects of monitoringRequests.values()
    )
    {
      for (const release of subjects.values())
      {
        release();
      }
    }

    monitoringRequests.clear();
  };
}