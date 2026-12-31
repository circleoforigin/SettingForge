import type { EventDefinition } from '@settingforge/module-sdk';

export const conditionsEventDefinitions:
  EventDefinition[] = [
    {
      id: 'Conditions.ConditionsChanged',
      label: 'Conditions Changed',
      description:
        'The environmental conditions or location of a monitored subject have changed.',

      delivery: 'transient',

      fields: [
        {
          key: 'subjectId',
          label: 'Subject ID',
          type: 'string',
        },
      ],
    },
    {
      id: 'Conditions.EffectsChanged',
      label: 'Gameplay Effects Changed',
      description:
        'The applicable gameplay effects or their sources have changed for a monitored subject.',

      delivery: 'transient',

      fields: [
        {
          key: 'subjectId',
          label: 'Subject ID',
          type: 'string',
        },
      ],
    },
  ];