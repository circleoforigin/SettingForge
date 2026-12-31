import type {
  GameplayEffectBinding,
} from '../../GameplayEffectBinding';

export const SRD_521_GAMEPLAY_EFFECT_BINDINGS:
  GameplayEffectBinding[] = [
    {
      id: 'moderateWind',
      requirements: [
        {
          type: 'condition',
          conditionId: 'windStrength',
          operator: 'equals',
          value: 'moderate',
        },
      ],
      effectIds: ['moderateWind'],
    },
    {
      id: 'strongWind',
      requirements: [
        {
          type: 'condition',
          conditionId: 'windStrength',
          operator: 'equals',
          value: 'strong',
        },
      ],
      effectIds: ['strongWind'],
    },
    {
      id: 'severeWind',
      requirements: [
        {
          type: 'condition',
          conditionId: 'windStrength',
          operator: 'equals',
          value: 'severe',
        },
      ],
      effectIds: ['severeWind'],
    },
  ];