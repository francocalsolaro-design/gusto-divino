# Gusto Divino – gestionale

App web installabile (PWA) che riproduce il gestionale `GustoDivino.ods` dell'enoteca Gusto Divino (Alessano).

- Nessun server e nessun account: i dati restano sull'iPhone (IndexedDB), con una copia automatica al giorno (ultime 30).
- Primo avvio: si importa il file `.ods`, oppure si ripristina un backup `.json`.
- Backup: Gestione › Backup e file › Esporta backup completo (.json). Esportazione anche in Excel (.xlsx).
- Funziona anche senza rete dopo il primo caricamento.

## Installazione su iPhone
1. Apri il link dell'app con **Safari**.
2. Tocca **Condividi** (il quadrato con la freccia) › **Aggiungi alla schermata Home** › **Aggiungi**.
3. Apri l'app dall'icona "Gusto Divino".

## Struttura
- `js/engine.js` motore di calcolo (tutte le formule del file)
- `js/ods.js` lettura del file .ods
- `js/store.js` archivio sul telefono e copie di sicurezza
- `js/ui-*.js` schermate
- `test/compare.js` confronto dei calcoli con LibreOffice
