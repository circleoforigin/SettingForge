import type {
  GameplayEffectDefinition,
} from '../../GameplayEffectDefinition';

export const SRD_521_GAMEPLAY_EFFECTS:
  GameplayEffectDefinition[] = [
    {
      id: 'moderateWind',
      name: 'Moderate Wind',
      description:
        'Small unprotected flames, such as candles, have a **50% chance** of being extinguished.',

      mechanics: [
        {
          operation: 'extinguish',
          target: 'flame',
          value: 0.5,
          requirements: [
            {
              property: 'size',
              operator: 'equals',
              value: 'small',
            },
            {
              property: 'protected',
              operator: 'equals',
              value: false,
            },
          ],
        },
      ],
    },

    {
      id: 'strongWind',
      name: 'Strong Wind',
      description:
        'Imposes a **-2 penalty** on ranged weapon attack rolls and *Wisdom (Perception)* checks that rely on hearing. ' +
        'Ranged weapon ranges are halved when attacking against the wind. ' +
        'Flying Speed increases by 10 feet when moving with the wind and decreases by 10 feet when moving against it. ' +
        'Extinguishes unprotected flames.',

      mechanics: [
        {
          operation: 'add',
          target: 'attackRoll',
          value: -2,
          requirements: [
            {
              property: 'attackType',
              operator: 'equals',
              value: 'rangedWeapon',
            },
          ],
        },
        {
          operation: 'add',
          target: 'abilityCheck',
          value: -2,
          requirements: [
            {
              property: 'ability',
              operator: 'equals',
              value: 'wisdom',
            },
            {
              property: 'skill',
              operator: 'equals',
              value: 'perception',
            },
            {
              property: 'sense',
              operator: 'equals',
              value: 'hearing',
            },
          ],
        },
        {
          operation: 'multiply',
          target: 'weaponRange',
          value: 0.5,
          requirements: [
            {
              property: 'attackType',
              operator: 'equals',
              value: 'rangedWeapon',
            },
            {
              property: 'relativeWindDirection',
              operator: 'equals',
              value: 'against',
            },
          ],
        },
        {
          operation: 'add',
          target: 'flyingSpeed',
          value: 10,
          requirements: [
            {
              property: 'relativeWindDirection',
              operator: 'equals',
              value: 'with',
            },
          ],
        },
        {
          operation: 'add',
          target: 'flyingSpeed',
          value: -10,
          requirements: [
            {
              property: 'relativeWindDirection',
              operator: 'equals',
              value: 'against',
            },
          ],
        },
        {
          operation: 'extinguish',
          target: 'flame',
          value: 1,
          requirements: [
            {
              property: 'protected',
              operator: 'equals',
              value: false,
            },
          ],
        },
      ],
    },

    {
      id: 'severeWind',
      name: 'Severe Wind',
      description:
        'Imposes **Disadvantage** on ranged weapon attack rolls and *Wisdom (Perception)* checks that rely on hearing. ' +
        'Ranged weapon ranges are halved when attacking against the wind. ' +
        'Flying creatures must land at the end of their turn or fall. ' +
        'Extinguishes unprotected flames. Protected flames have a **50% chance** of being extinguished.',

      mechanics: [
        {
          operation: 'disadvantage',
          target: 'attackRoll',
          requirements: [
            {
              property: 'attackType',
              operator: 'equals',
              value: 'rangedWeapon',
            },
          ],
        },
        {
          operation: 'disadvantage',
          target: 'abilityCheck',
          requirements: [
            {
              property: 'ability',
              operator: 'equals',
              value: 'wisdom',
            },
            {
              property: 'skill',
              operator: 'equals',
              value: 'perception',
            },
            {
              property: 'sense',
              operator: 'equals',
              value: 'hearing',
            },
          ],
        },
        {
          operation: 'multiply',
          target: 'weaponRange',
          value: 0.5,
          requirements: [
            {
              property: 'attackType',
              operator: 'equals',
              value: 'rangedWeapon',
            },
            {
              property: 'relativeWindDirection',
              operator: 'equals',
              value: 'against',
            },
          ],
        },
        {
          operation: 'landOrFall',
          target: 'flyingCreature',
          requirements: [
            {
              property: 'trigger',
              operator: 'equals',
              value: 'endOfTurn',
            },
          ],
        },
        {
          operation: 'extinguish',
          target: 'flame',
          value: 1,
          requirements: [
            {
              property: 'protected',
              operator: 'equals',
              value: false,
            },
          ],
        },
        {
          operation: 'extinguish',
          target: 'flame',
          value: 0.5,
          requirements: [
            {
              property: 'protected',
              operator: 'equals',
              value: true,
            },
          ],
        },
      ],
    },
  ];