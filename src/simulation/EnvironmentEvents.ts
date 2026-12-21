import type { PartialWeatherState } from './EnvironmentService';

export const REGIONS_WEATHER_CHANGED =
  'Regions.WeatherChanged';

export interface RegionsWeatherChangedPayload
{
  projectId: string;
  pieceId: string;

  sector: {
    worldMapId: string;
    x: number;
    y: number;
  };

  time: number;

  weather: Partial<Omit<PartialWeatherState, 'wind'>> & {
    wind?: Partial<PartialWeatherState['wind']>;
  };
}