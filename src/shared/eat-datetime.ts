const nairobiTime = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Africa/Nairobi", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
});

export function eatDateTimeInput(value: string) {
  return nairobiTime.format(new Date(value)).replace(" ", "T");
}

export function eatDateTimeValue(value: string, initial?: string) {
  const input = value.length === 16 ? value + ":00" : value;
  if (initial && input === eatDateTimeInput(initial)) return initial;
  const date = new Date(input + "+03:00");
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}
