import type {
  EnvironmentConditionId,
  EnvironmentDefinitions,
} from './EnvironmentDefinitions';

import type {
  EnvironmentState,
} from './EnvironmentSettings';

export type EnvironmentConditionValue =
  string | number | boolean;

export type EnvironmentConditionContext = Partial<
  Record<EnvironmentConditionId, EnvironmentConditionValue>
>;

export function createEnvironmentConditionContext(
  state: EnvironmentState,
  definitions: EnvironmentDefinitions
): EnvironmentConditionContext
{
  const windStrength =
    definitions.windStrength.find(
      definition =>
        state.wind.speed >= definition.minimumSpeed &&
        state.wind.speed <= definition.maximumSpeed
    );

  return {
    temperature: state.temperature,
    visibility: state.visibility.typeId,
    cloudCover: state.cloudCoverTypeId,
    precipitation: state.precipitation.typeId,
    precipitationType:
      state.precipitation.typeId === 'dry'
        ? undefined
        : state.precipitation.precipitationTypeId ??
          (
            state.temperature <=
              definitions.temperature.rainSnowThreshold
              ? 'snow'
              : 'rain'
          ),
    windStrength: windStrength?.id,
    windSpeed: state.wind.speed,
    season: state.seasonId,
  };
}