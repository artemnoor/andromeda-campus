import type { DTO } from "@/api";

const encoder = new TextEncoder();
const calendarDate = (value: string) => new Date(value).toISOString().replace(/[-:]|\.\d{3}/g, "");
const calendarText = (value: string) => value.replace(/\\/g, "\\\\").replace(/\r?\n|\r/g, "\\n")
  .replace(/[,;]/g, "\\$&");

function fold(line: string) {
  let bytes = 0;
  let result = "";
  for (const char of line) {
    const length = encoder.encode(char).length;
    if (bytes + length > 75) {
      result += "\r\n ";
      bytes = 1;
    }
    result += char;
    bytes += length;
  }
  return result;
}

export function calendarLink(item: DTO["EventDetail"], url: string, now: number) {
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Andromeda Campus//Events//RU", "BEGIN:VEVENT",
    "UID:" + item.slug + "@" + new URL(url).host, "DTSTAMP:" + calendarDate(new Date(now).toISOString()),
    "DTSTART:" + calendarDate(item.starts_at),
    ...(item.ends_at && new Date(item.ends_at) > new Date(item.starts_at)
      ? ["DTEND:" + calendarDate(item.ends_at)] : []),
    "SUMMARY:" + calendarText(item.name),
    ...(item.location ? ["LOCATION:" + calendarText(item.location)] : []),
    "DESCRIPTION:" + calendarText([item.summary, item.conditions, url].filter(Boolean).join("\n")),
    "URL:" + url, "END:VEVENT", "END:VCALENDAR", "",
  ];
  return "data:text/calendar;charset=utf-8," + encodeURIComponent(lines.map(fold).join("\r\n"));
}
