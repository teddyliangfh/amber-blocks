import { MapScreen } from '../screens/MapScreen';
import { useSwapKey } from '../screens/swap-key';

export default function MapRoute() {
  const key = useSwapKey();
  return key === null ? null : <MapScreen key={key} />;
}
