type Sensor = { requestPermission?: () => Promise<string> }

// iPadOS can use the desktop Safari user agent.
export function isIPad() {
  return /iPad/i.test(navigator.userAgent) ||
    (/Mac/i.test(navigator.platform) && navigator.maxTouchPoints > 1)
}

async function permission(sensor: Sensor | undefined) {
  if (!sensor) return false
  try {
    return !sensor.requestPermission || await sensor.requestPermission() === 'granted'
  } catch { return false }
}

// Only share the decision within this page. Safari may ask again on a later visit.
let access: Promise<[boolean, boolean]> | undefined

export function requestSensorAccess() {
  // Start both requests in the tap handler, even while the game is loading.
  return access ??= Promise.all([
    permission(window.DeviceOrientationEvent as Sensor),
    permission(window.DeviceMotionEvent as Sensor)
  ])
}
