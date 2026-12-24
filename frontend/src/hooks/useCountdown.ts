import { useEffect, useState } from "react";

interface CountdownValue {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  isLive: boolean;
}

function getCountdown(target: Date): CountdownValue {
  const remaining = Math.max(0, target.getTime() - Date.now());
  const secondsTotal = Math.floor(remaining / 1000);
  return {
    days: Math.floor(secondsTotal / 86_400),
    hours: Math.floor((secondsTotal % 86_400) / 3_600),
    minutes: Math.floor((secondsTotal % 3_600) / 60),
    seconds: secondsTotal % 60,
    isLive: remaining === 0,
  };
}

export function useCountdown(target: Date): CountdownValue {
  const [value, setValue] = useState(() => getCountdown(target));

  useEffect(() => {
    const timer = window.setInterval(() => setValue(getCountdown(target)), 1000);
    return () => window.clearInterval(timer);
  }, [target]);

  return value;
}
