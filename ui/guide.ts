export const prompts=["Jak czytać świecę?", "Co to jest spread?", "Jak porównać pary?"];

/** Closed, local glossary. Never interpolate untrusted text into Markdown. */
export function explain(text: string) {
  const question=text.normalize("NFKC").toLowerCase();
  if (/spread|arkusz|kupn|sprzedaż/.test(question)) {
    return "**Spread** to różnica między najniższą ceną sprzedaży i najwyższą ceną kupna.\n\nPrzykład: przy cenach 100,02 i 100,00 spread wynosi **0,02**. To przykład obliczenia, nie aktualne notowanie.";
  }
  if (/świe|swie|wykres|ohlc|interwa/.test(question)) {
    return "**Jedna świeca** opisuje wybrany przedział czasu. Dla interwału 5m to pięć minut.\n\n- **O / C**: cena otwarcia i zamknięcia.\n- **H / L**: najwyższa i najniższa cena.\n\nWybierz świecę na wykresie, by zobaczyć jej wartości.";
  }
  if (/porów|porow|anali|skaner|pary|rank|zmian/.test(question)) {
    return "Otwórz **Analitykę** i przejdź do **Skanera rynku**. Porównaj zmianę 24 h i zakres cen.\n\nZmiana pokazuje kierunek, a zakres wskazuje, jak daleko maksimum leży od minimum w tym okresie.";
  }
  return "To lokalny słownik, nie AI. Mogę wyjaśnić **świece**, **spread** i **skaner rynku**. Wybierz temat nad polem wiadomości.";
}
