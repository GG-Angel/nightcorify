const svgCoordinateDecimalPlaces = 2;

export const formatSvgCoordinate = (coordinate: number): string => coordinate.toFixed(svgCoordinateDecimalPlaces);
