import type {
  PartialWeatherState
} from './EnvironmentService';

export const REGIONS_WEATHER_CHANGED =
  'Regions.WeatherChanged';

export interface EnvironmentLocation
{
  pieceName: string;
  mapName: string;
  areaName?: string;
}

export interface RegionsWeatherChangedPayload
  extends EnvironmentLocation
{
  projectId: string;
  pieceId: string;

  sector: {
    worldMapId: string;
    x: number;
    y: number;
  };

  time: number;

  weather: PartialWeatherState;
}