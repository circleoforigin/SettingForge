import type {
  EnvironmentConditionRequirement,
} from './EnvironmentDefinitions';

import type {
  EnvironmentConditionContext,
} from './EnvironmentConditionContext';

export function evaluateEnvironmentRequirement(
  requirement: EnvironmentConditionRequirement,
  context: EnvironmentConditionContext
): boolean
{
  switch (requirement.type)
  {
    case 'all':
      return requirement.requirements.every(
        child =>
          evaluateEnvironmentRequirement(
            child,
            context
          )
      );

    case 'any':
      return requirement.requirements.some(
        child =>
          evaluateEnvironmentRequirement(
            child,
            context
          )
      );

    case 'not':
      return !evaluateEnvironmentRequirement(
        requirement.requirement,
        context
      );

    case 'condition':
    {
      const actual =
        context[requirement.conditionId];

      const expected =
        requirement.value;

      if (actual === undefined)
      {
        return false;
      }

      switch (requirement.operator)
      {
        case 'equals':
          return actual === expected;

        case 'notEquals':
          return actual !== expected;

        case 'greaterThan':
          return typeof actual === 'number' &&
            typeof expected === 'number' &&
            actual > expected;

        case 'lessThan':
          return typeof actual === 'number' &&
            typeof expected === 'number' &&
            actual < expected;

        case 'greaterThanOrEqual':
          return typeof actual === 'number' &&
            typeof expected === 'number' &&
            actual >= expected;

        case 'lessThanOrEqual':
          return typeof actual === 'number' &&
            typeof expected === 'number' &&
            actual <= expected;

        default:
          return false;
      }
    }

    default:
      return false;
  }
}