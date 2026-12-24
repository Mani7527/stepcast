// German: "du". The space before … is a non-breaking one. What each text is for: en.ts.

import type { Dictionary } from "./en";

const de: Dictionary = {
  ui: {
    common: {
      language: "Sprache",
      close: "Schließen",
      cancel: "Abbrechen",
      edit: "Bearbeiten",
      delete: "Löschen",
      tryAgain: "Erneut versuchen",
      copyLink: "Link kopieren",
      copyFailed: "Automatisches Kopieren hat nicht geklappt. Markiere den Link und kopiere ihn.",
      copyEditLink: "Privaten Bearbeitungslink kopieren",
      editLinkCopied:
        "Privater Bearbeitungslink kopiert. Wer ihn hat, kann diese Anleitung ändern oder löschen. Behalte ihn also für dich.",
      editLinkNotCopied:
        "Automatisches Kopieren hat nicht geklappt. Markiere diesen privaten Bearbeitungslink und kopiere ihn. Wer ihn hat, kann diese Anleitung ändern oder löschen. Behalte ihn also für dich:",
      newGuide: "Neue Anleitung",
      myGuides: "Meine Anleitungen",
      untitled: "Anleitung ohne Titel",
      screenshot: "Screenshot zu Schritt {n}",
      editNamed: "„{title}“ bearbeiten",
      deleteNamed: "„{title}“ löschen",
      confirmDelete: "„{title}“ löschen? Die Anleitung ist dann endgültig weg, und ihr Link funktioniert für niemanden mehr.",
      forgets: "Wenn du StepCast eine Woche lang nicht besuchst, kann dieser Browser das Gespeicherte löschen.",
    },
    account: {
      signIn: "Anmelden",
      signOut: "Abmelden",
      menu: "Konto: {name}",
    },
    guide: {
      steps: { one: "{n} Schritt", other: "{n} Schritte" },
      published: "{steps}, veröffentlicht am {date}",
      updated: "{steps}, aktualisiert am {date}",
      failed: "Diese Anleitung konnte nicht geladen werden",
      failedText: "Bei uns ist etwas schiefgelaufen. Versuch es gleich noch einmal.",
      home: "Startseite",
    },
    player: {
      role: "Schritt-für-Schritt-Ansicht",
      noScreenshot: "Dieser Schritt hat keinen Screenshot.",
      play: "Abspielen",
      pause: "Pause",
      replay: "Wiederholen",
      readAloud: "Vorlesen",
      stopReading: "Nicht mehr vorlesen",
      position: "{n} von {total}",
      back: "Zurück",
      next: "Weiter",
      noVoice: "Dieses Gerät hat keine Stimme für diese Sprache: {language}.",
      voiceFailed: "Die Stimme funktioniert gerade nicht.",
    },
    reactions: {
      question: "Hat dir diese Anleitung geholfen?",
      yes: "Ja",
      no: "Nein",
      thanks: "Danke für deine Antwort.",
    },
    share: {
      open: "Schritt für Schritt zeigen",
      walkthrough: "Schritt-für-Schritt-Ansicht",
      pdf: "Als PDF speichern",
      loadingPdf: "Screenshots werden geladen …",
      copied: "Link kopiert",
      missing: {
        one: "{n} Screenshot wurde nicht geladen. PDF ohne ihn erstellen?",
        other: "{n} Screenshots wurden nicht geladen. PDF ohne sie erstellen?",
      },
    },
    video: {
      title: "Als Video exportieren",
      intro:
        "Jeder Schritt wird zu einer Szene, die auf die Stelle zum Klicken zoomt, mit Untertiteln. Das Video entsteht auf deinem Computer; für die Stimme wird der Text der Schritte an Google Gemini gesendet.",
      voice: "Stimme",
      kore: "Kore (klar, bestimmt)",
      aoede: "Aoede (leicht, entspannt)",
      puck: "Puck (munter)",
      charon: "Charon (tief, sachlich)",
      silent: "Keine Stimme, nur Untertitel",
      progress: "{doing}: {percent}",
      starting: "Wird gestartet",
      recording: "Stimme wird aufgenommen",
      making: "Video wird erstellt",
      ready: "Dein Video ist fertig.",
      make: "Video erstellen",
      download: "Video herunterladen",
    },
    library: {
      signInFailed: "Die Anmeldung hat nicht geklappt. Versuch es noch einmal.",
      signInCancelled: "Die Anmeldung wurde abgebrochen.",
      signInWhy:
        "Melde dich an, um deine Anleitungen auf allen Geräten zu haben. Zum Veröffentlichen brauchst du kein Konto.",
      continueWith: "Weiter mit {provider}",
      loading: "Deine Anleitungen werden geladen …",
      emptyTitle: "Noch nichts veröffentlicht",
      emptyText: "Hier stehen alle Anleitungen, die du veröffentlichst. Du kannst sie hier bearbeiten oder offline nehmen.",
      toAdd: {
        one: "In diesem Browser ist {n} Anleitung, die noch nicht in deinem Konto ist.",
        other: "In diesem Browser sind {n} Anleitungen, die noch nicht in deinem Konto sind.",
      },
      add: "Zu meinem Konto hinzufügen",
      added: {
        one: "{n} Anleitung wurde zu deinem Konto hinzugefügt.",
        other: "{n} Anleitungen wurden zu deinem Konto hinzugefügt.",
      },
      nothingToAdd: "Es gibt nichts hinzuzufügen: Diese Anleitungen wurden gelöscht oder sind in einem anderen Konto.",
      deleted: "„{title}“ wurde gelöscht. Der Link funktioniert nicht mehr.",
      published: "Veröffentlicht am {date}",
      updated: "Aktualisiert am {date}",
      views: "Aufrufe",
      helpful: "Hilfreich",
      noAnswers: "Keine Antworten",
      share: "{percent} von {n}",
    },
    published: {
      title: "Veröffentlichte Anleitungen in diesem Browser",
      deleting: "Wird gelöscht …",
      deleted:
        "„{title}“ wurde gelöscht. Der Link funktioniert nicht mehr. Kopien der Screenshots können noch bis zu 5 Minuten im Cache bleiben, und in den Browsern von Leuten, die die Anleitung schon geöffnet haben.",
      remove: "Aus dieser Liste entfernen (der Link bleibt online)",
      removeNamed: "„{title}“ aus dieser Liste entfernen",
      copyEditNamed: "Privaten Bearbeitungslink kopieren: „{title}“",
      confirmRemove:
        "„{title}“ aus dieser Liste entfernen? Der Link bleibt online, und dieser Browser vergisst den Löschschlüssel. Danach kannst du die Anleitung nur noch mit ihrem privaten Bearbeitungslink ändern oder löschen.",
      removed: "„{title}“ wurde aus dieser Liste entfernt. Der Link bleibt online.",
      note:
        "Die Liste ist nur in diesem Browser gespeichert, genau wie die Schlüssel, mit denen du die Links bearbeiten oder löschen kannst. Wenn du die Daten dieser Website löschst, geht das nur noch mit dem privaten Bearbeitungslink einer Anleitung. „Löschen“ nimmt einen Link offline; ✕ entfernt ihn nur aus dieser Liste.",
    },
    studio: {
      intro:
        "Teile einen Tab oder ein Fenster, erledige die Aufgabe einmal, erkläre sie dabei laut und beende dann die Aufnahme. StepCast wählt die wichtigsten Screenshots aus und schreibt die Anleitung.",
      topic: "Was zeigst du? (optional)",
      topicExample: "z. B. GitHub-Repository anlegen",
      speak: "Ich spreche",
      write: "Anleitung schreiben auf",
      narrate: "Meine Stimme aufnehmen",
      captions: "(Live-Untertitel gibt es nur in Chrome und Edge)",
      start: "Aufnahme starten",
      or: "oder",
      upload: "Video hochladen",
      note: "Bis zu 5 Minuten. Die Aufnahme bleibt in deinem Browser; die wichtigsten Screenshots und deine Erklärung werden an Google Gemini gesendet, um die Anleitung zu schreiben. Nimm deshalb keine Passwörter oder privaten Daten auf.",
      earlier: "Suchst du etwas, das du schon gemacht hast? <link>Meine Anleitungen öffnen</link>",
      recording: "Aufnahme läuft",
      captured: { one: "wichtiger Screenshot aufgenommen", other: "wichtige Screenshots aufgenommen" },
      talk: "Sprich einfach los. Deine Worte erscheinen hier.",
      audioOnly: "Ton wird aufgenommen …",
      stop: "Beenden und Anleitung schreiben",
      tip: "Tipp: Wechsle zum geteilten Tab und erledige deine Aufgabe. Komm zum Beenden hierher zurück.",
      opening: "Deine Anleitung wird geöffnet …",
      reading: "Dein Video wird gelesen …",
      finding: "Die wichtigsten Momente in deinem Video werden gesucht …",
      preparing: {
        one: "{n} wichtiger Screenshot wird vorbereitet …",
        other: "{n} wichtige Screenshots werden vorbereitet …",
      },
      writing: "Deine Anleitung wird geschrieben …",
      retry: {
        one: "Deine Aufnahme ist noch da ({n} Screenshot). Du kannst es noch einmal versuchen, ohne neu aufzunehmen.",
        other: "Deine Aufnahme ist noch da ({n} Screenshots). Du kannst es noch einmal versuchen, ohne neu aufzunehmen.",
      },
      discardRecording: "Aufnahme verwerfen",
      continue: "Mach da weiter, wo du aufgehört hast",
      unfinished: "{steps}, noch nicht veröffentlicht. Zuletzt bearbeitet am {date}.",
      unpublished: "{steps}, mit noch nicht veröffentlichten Änderungen. Zuletzt bearbeitet am {date}.",
      showAll: "Alle {n} anzeigen",
      kept: "Diese Anleitungen sind nur in diesem Browser gespeichert.",
      resume: "Weiter bearbeiten",
      discard: "Verwerfen",
      resumeNamed: "„{title}“ weiter bearbeiten",
      discardNamed: "„{title}“ verwerfen",
      confirmDrop: "„{title}“ verwerfen? Die Anleitung wurde nie veröffentlicht und lässt sich nicht wiederherstellen.",
      confirmDropChanges: "Deine Änderungen an „{title}“ verwerfen? Der veröffentlichte Link bleibt, wie er ist.",
      confirmStop:
        "Diese Anleitung nicht weiter bearbeiten? Änderungen seit der letzten Aktualisierung gehen verloren; der veröffentlichte Link bleibt, wie er ist.",
      confirmDiscard:
        "Diese Anleitung verwerfen und eine neue Aufnahme beginnen? Wenn du sie behalten willst, veröffentliche oder exportiere sie vorher.",
      confirmReplace:
        "Neue Anleitung beginnen? Aus deiner letzten Aufnahme ist noch keine Anleitung geworden. Sie wird verworfen.",
      notKept:
        "Dieser Browser konnte deine Änderungen nicht speichern. Veröffentliche oder exportiere die Anleitung, bevor du diese Seite verlässt.",
      demo: "Demomodus: Auf dem Server ist kein <code>GEMINI_API_KEY</code> eingerichtet, deshalb sind diese Schritte nur Platzhalter.",
    },
    editor: {
      heading: "Anleitung bearbeiten",
      preview: "Vorschau",
      back: "Zurück zum Bearbeiten",
      undo: "Rückgängig",
      redo: "Wiederherstellen",
      rewrite: "Mit KI umschreiben",
      simplify: "Für Einsteiger vereinfachen",
      concise: "Kürzer fassen",
      detailed: "Mehr Details hinzufügen",
      fix: "Grammatik korrigieren",
      translate: "Übersetzen in",
      chooseLanguage: "Sprache auswählen",
      translateNow: "Übersetzen",
      export: "Exportieren",
      exportVideo: "Video mit Stimme (MP4)",
      exportHtml: "Webseite (HTML)",
      startOver: "Neu anfangen",
      publish: "Link veröffentlichen",
      publishNew: "Unter neuem Link veröffentlichen",
      update: "Link aktualisieren",
      rewriting: "Die KI schreibt um …",
      translating: "Wird übersetzt …",
      rewritten: "Fertig. Mit „Rückgängig“ kommst du zur vorherigen Fassung zurück.",
      publishing: "Wird veröffentlicht …",
      updating: "Wird aktualisiert …",
      hiding: "Wird ausgeblendet …",
      hidden: "Ausgeblendet. Diese Pixel sind aus dem Screenshot gelöscht, nicht nur verdeckt.",
      hideFailed: "Dieser Screenshot konnte nicht geändert werden. Entferne ihn oder wähle einen anderen.",
      flags: {
        one: "<b>{n} private Angabe ist vielleicht zu sehen:</b> {details}. Sie ist unten auf den Screenshots umrandet. Die KI kann etwas übersehen, also sieh auch selbst nach.",
        other:
          "<b>{n} private Angaben sind vielleicht zu sehen:</b> {details}. Sie sind unten auf den Screenshots umrandet. Die KI kann etwas übersehen, also sieh auch selbst nach.",
      },
      privateDetail: "private Angabe",
      hiddenBefore: "etwas, das du ausgeblendet hattest",
      hideAll: "Alle ausblenden",
      keepAll: "So lassen",
      confirmFlags: {
        one: "{n} private Angabe ist vielleicht noch auf den Screenshots zu sehen. Trotzdem fortfahren?",
        other: "{n} private Angaben sind vielleicht noch auf den Screenshots zu sehen. Trotzdem fortfahren?",
      },
      published: "Veröffentlicht.",
      publishedCopied: "Veröffentlicht. Der Link ist kopiert.",
      updated: "Aktualisiert.",
      updatedCopied: "Aktualisiert. Der Link ist kopiert.",
      copyEmbed: "Einbettungscode kopieren",
      embedCopied: "Einbettungscode kopiert. Füge ihn in das HTML deiner Website ein.",
      embedNotCopied: "Automatisches Kopieren hat nicht geklappt. Markiere diesen Code und kopiere ihn:",
      anyone: "Alle, die den Link haben, können die Anleitung sehen.",
      canChange:
        "Wenn du sie später ändern oder offline nehmen willst, öffne in diesem Browser „Meine Anleitungen“ oder nutze ihren privaten Bearbeitungslink.",
      inAccount: "Wenn du sie später ändern oder offline nehmen willst, öffne „Meine Anleitungen“.",
      keyNotSaved:
        "Dieser Browser konnte den Schlüssel nicht speichern, mit dem du diesen Link später ändern oder löschen kannst. Kopiere den privaten Bearbeitungslink und bewahre ihn sicher auf.",
      noKey:
        "Dieser Link kann später nicht geändert oder gelöscht werden: Die Datenbank der Website muss aktualisiert werden (falls du die Website betreibst: supabase.sql noch einmal ausführen).",
      changed:
        "Du hast die Anleitung seit der Veröffentlichung bearbeitet. Wähle „Link aktualisieren“, um die neueste Fassung zu teilen.",
      unpublished: "Das sind deine Änderungen vom {date}. Sie sind noch nicht veröffentlicht.",
      seePublic: "Öffentliche Fassung ansehen",
      usePublic: "Öffentliche Fassung verwenden",
      usingPublic: "Das ist die öffentliche Fassung. Mit „Rückgängig“ bekommst du deine zurück.",
      useNewer: "Neuere Fassung verwenden",
      replace: "Durch meine ersetzen",
      title: "Titel der Anleitung",
      summary: "Zusammenfassung",
      hint: "Setze **zwei Sternchen** vor und hinter den Namen einer Schaltfläche, um ihn fett zu machen. Klicke auf einen Screenshot, um den roten Kreis zu verschieben, oder nimm die Pfeiltasten.",
      drag: "Ziehen, um die Reihenfolge zu ändern",
      stepTitle: "Titel von Schritt {n}",
      stepText: "Beschreibung von Schritt {n}",
      stepTip: "Tipp zu Schritt {n}",
      describe: "Beschreibe diesen Schritt …",
      addTip: "Tipp hinzufügen (optional)",
      moveUp: "Nach oben",
      moveDown: "Nach unten",
      moveUpStep: "Schritt {n} nach oben verschieben",
      moveDownStep: "Schritt {n} nach unten verschieben",
      deleteStep: "Schritt {n} löschen",
      moveRing: "Screenshot zu Schritt {n}. Mit den Pfeiltasten verschiebst du den roten Kreis.",
      changeScreenshot: "Screenshot ändern",
      addScreenshot: "Screenshot hinzufügen",
      removeScreenshot: "Screenshot entfernen",
      removeRing: "Kreis entfernen",
      hide: "Private Daten ausblenden",
      doneHiding: "Ausblenden beenden",
      hideHint: "Ziehe auf dem Screenshot über einen Namen, eine E-Mail-Adresse oder eine Nummer, um sie zu löschen.",
      addBelow: "Schritt darunter einfügen",
      addStep: "Schritt hinzufügen",
      newStep: "Neuer Schritt",
      transcript: "Abschrift deiner Erklärung",
    },
    errors: {
      unknown: "Etwas ist schiefgelaufen. Versuch es noch einmal.",
      offline: "StepCast ist nicht erreichbar. Prüfe deine Verbindung und versuch es noch einmal.",
      server: { other: "Serverfehler ({n}). Versuch es gleich noch einmal." },
      waitMinutes: {
        one: "Zu viele Anfragen. Warte {n} Minute und versuch es dann noch einmal.",
        other: "Zu viele Anfragen. Warte {n} Minuten und versuch es dann noch einmal.",
      },
      waitSeconds: {
        one: "Zu viele Anfragen. Warte {n} Sekunde und versuch es dann noch einmal.",
        other: "Zu viele Anfragen. Warte {n} Sekunden und versuch es dann noch einmal.",
      },
      badRequest: "Diese Anfrage war ungültig. Lade die Seite neu und versuch es noch einmal.",
      cantRecord:
        "Dieser Browser kann den Bildschirm nicht aufnehmen. Nimm Chrome, Edge, Firefox oder Safari auf einem Computer, oder lade ein Video hoch.",
      sharingStopped:
        "Die Bildschirmfreigabe wurde beendet, bevor die Aufnahme begonnen hat. Starte noch einmal, wenn du so weit bist.",
      screenBlocked:
        "Dein Computer hat diesen Browser den Bildschirm nicht aufnehmen lassen. Erlaube es auf einem Mac in den Systemeinstellungen unter Datenschutz & Sicherheit und starte dann den Browser neu.",
      micBlocked: "Das Mikrofon ist blockiert, deshalb hat diese Aufnahme keinen Ton.",
      noPicture: "Der geteilte Bildschirm konnte nicht angezeigt werden. Starte noch einmal.",
      noScreenshots: "Es wurden keine Screenshots aufgenommen. Nimm ein paar Sekunden länger auf.",
      videoFormat: "Dein Browser kann dieses Videoformat nicht lesen.",
      aiBusy: "Der KI-Dienst ist gerade überlastet. Versuch es in einer Minute noch einmal.",
      aiEmpty: "Die KI hat nichts zurückgegeben. Vielleicht hat sie abgelehnt, was auf dem Bildschirm zu sehen ist.",
      aiRefused: "Der KI-Dienst konnte das nicht verarbeiten. Versuch es noch einmal mit einer kürzeren Aufnahme.",
      aiMixedUp: "Die KI hat die Schritte durcheinandergebracht. Versuch es noch einmal.",
      aiNoSteps: "Die KI hat in dieser Aufnahme keine Schritte gefunden. Versuch es noch einmal oder nimm länger auf.",
      noAiKey: "Zum Umschreiben mit KI muss auf dem Server ein GEMINI_API_KEY eingerichtet sein.",
      chooseLanguage: "Wähle eine Sprache für die Übersetzung.",
      cantMakeVideo:
        "Dieser Browser kann keine Videodateien erstellen. Nimm eine aktuelle Version von Chrome, Edge oder Safari auf einem Computer.",
      cantAddSound: "Dieser Browser kann einem Video keinen Ton hinzufügen. Wähle „Keine Stimme, nur Untertitel“.",
      noVoiceKey: "Für die KI-Stimme muss auf dem Server ein GEMINI_API_KEY eingerichtet sein.",
      nothingToRead: "Es gibt nichts vorzulesen.",
      voiceLimit:
        "Das Limit für die KI-Stimme ist im Moment erreicht. Versuch es später noch einmal oder erstelle das Video nur mit Untertiteln.",
      voiceBusy:
        "Die KI-Stimme antwortet nicht. Versuch es in einer Minute noch einmal oder erstelle das Video nur mit Untertiteln.",
      emptyGuide: "Die Anleitung ist leer. Füge einen Titel und mindestens einen Schritt hinzu.",
      titleTooLong: { other: "Der Titel ist zu lang. Höchstens {n} Zeichen sind möglich." },
      summaryTooLong: { other: "Die Zusammenfassung ist zu lang. Höchstens {n} Zeichen sind möglich." },
      stepTooLong: { other: "Schritt {n} ist zu lang. Kürze den Titel, die Beschreibung oder den Tipp." },
      tooManySteps: { other: "Das sind zu viele Schritte. Eine Anleitung kann höchstens {n} haben." },
      tooLarge: "Diese Anleitung ist zu groß zum Veröffentlichen. Entferne ein paar Screenshots und versuch es noch einmal.",
      notFound: "Anleitung nicht gefunden.",
      notYours:
        "Die Anleitung wurde nicht gefunden oder aus einem anderen Browser oder mit einem anderen Konto veröffentlicht.",
      changedElsewhere: "Diese Anleitung wurde woanders geändert, nachdem du sie geöffnet hast.",
      cantLoad: "Die Anleitung konnte nicht geladen werden. Versuch es gleich noch einmal.",
      cantSave: "Die Anleitung konnte nicht gespeichert werden. Versuch es gleich noch einmal.",
      storageFull: "Der Speicher ist voll, deshalb können gerade keine Anleitungen gespeichert werden.",
      storageSetup:
        "Der Speicher für Anleitungen ist auf dieser Website nicht richtig eingerichtet. Falls du die Website betreibst: Im Serverprotokoll steht, was zu tun ist.",
      signInFirst: "Melde dich an, um deine Bibliothek zu nutzen.",
      noProvider: "Diese Anmeldemöglichkeit ist nicht verfügbar.",
    },
  },

  pages: {
    site: {
      title: "StepCast: Aus einer Bildschirmaufnahme wird eine Schritt-für-Schritt-Anleitung",
      description:
        "Nimm deinen Bildschirm einmal auf, während du erklärst. StepCast wählt die wichtigsten Screenshots aus und schreibt eine Anleitung, die du bearbeiten, übersetzen, teilen und als vertontes Video exportieren kannst.",
      skip: "Zum Inhalt springen",
      nav: "Hauptmenü",
      example: "Beispiel",
      tagline: "StepCast. Einmal zeigen, Anleitung teilen.",
      privacy: "Datenschutz",
      terms: "Nutzungsbedingungen",
      source: "Quellcode",
    },
    home: {
      title: "Einmal zeigen. Anleitung teilen.",
      intro:
        "Nimm deinen Bildschirm auf, während du eine Aufgabe erklärst. StepCast macht daraus eine Schritt-für-Schritt-Anleitung mit Screenshots, die du bearbeiten, übersetzen und teilen kannst.",
      record: "Anleitung aufnehmen",
      example: "Beispiel ansehen",
      free: "Kostenlos und ohne Konto. Die Aufnahme funktioniert in Browsern auf dem Computer.",
      abilitiesTitle: "Weniger Zeit für Screenshots, mehr Zeit fürs Erklären",
      abilities: [
        {
          title: "Behält die Screenshots, die zählen",
          text: "Dein Browser vergleicht die Bilder während der Aufnahme und behält die Momente, in denen sich der Bildschirm geändert hat. Das Video selbst wird nie hochgeladen.",
        },
        {
          title: "Schreibt die Schritte und findet die Schaltfläche",
          text: "Die KI liest die Screenshots zusammen mit deiner Erklärung, schreibt jeden Schritt mit dem genauen Namen der Schaltfläche und setzt den roten Kreis dorthin, wo man klickt.",
        },
        {
          title: "Entfernt private Daten endgültig",
          text: "Sie weist auf E-Mail-Adressen, Telefonnummern und Schlüssel hin, die ihr auffallen. Über alles andere ziehst du mit der Maus. Die Pixel werden ersetzt, darunter bleibt also nichts, was man wiederherstellen könnte.",
        },
        {
          title: "Bleibt aktuell",
          text: "Wenn sich ein Bildschirm ändert, bearbeitest du einfach die veröffentlichte Anleitung. Link, Einbettung und Vorschau zeigen dann alle die neue Fassung.",
        },
      ],
      languagesTitle: "Sprich eine Sprache, veröffentliche in einer anderen",
      languages: {
        other:
          "Sprich und schreib in einer von {n} Sprachen und übersetze die fertige Anleitung, ohne sie neu aufzunehmen.",
      },
      outputsTitle: "Stell sie dorthin, wo gefragt wird",
      outputs: [
        {
          title: "Link",
          text: "Eine schnelle Seite mit Vorschaukarte, einer Schritt-für-Schritt-Ansicht und der Frage „Hat dir das geholfen?“.",
        },
        {
          title: "Einbettung",
          text: "Mit einer Zeile Code kommt die Schritt-für-Schritt-Ansicht in ein Hilfecenter, ein Wiki oder einen Kurs.",
        },
        {
          title: "Vertontes Video",
          text: "Ein MP4, das auf jeden Klick zoomt, mit Untertiteln und einer KI-Stimme in der Sprache der Anleitung.",
        },
        {
          title: "PDF, HTML oder Markdown",
          text: "Zum Drucken, zum Archivieren oder für die Dokumentation, die du schon hast.",
        },
      ],
      closingTitle: "Was wirst du immer wieder gefragt?",
      closing: "Nimm die Antwort jetzt auf. Wer als Nächstes fragt, bekommt einen Link.",
    },
    card: {
      alt: "StepCast: Einmal zeigen, Anleitung teilen",
      line1: "Einmal zeigen.",
      line2: "Anleitung teilen.",
      text: "Aus einer Bildschirmaufnahme wird eine Schritt-für-Schritt-Anleitung",
    },
    example: { title: "Beispielanleitung", description: "So sieht eine veröffentlichte StepCast-Anleitung aus." },
    studio: {
      description:
        "Nimm deinen Bildschirm auf oder lade ein Video hoch und erhalte eine Schritt-für-Schritt-Anleitung, die du bearbeiten kannst.",
    },
    notFound: {
      title: "Seite nicht gefunden",
      text: "Unter dieser Adresse gibt es nichts.",
      home: "Zur Startseite",
    },
    guide: {
      notFoundTitle: "Anleitung nicht gefunden",
      notFound: "Diese Anleitung ist nicht hier",
      notFoundText: "Vielleicht ist der Link falsch geschrieben, oder die Anleitung wurde gelöscht.",
      make: "Eigene Anleitung erstellen",
      what: "Was ist StepCast?",
      madeWith: "Erstellt mit <link>StepCast</link>",
      cardAlt: "Vorschau einer Schritt-für-Schritt-Anleitung, erstellt mit StepCast",
    },
    embed: {
      title: "Anleitung",
      open: "Ganze Anleitung in StepCast öffnen",
      notFoundText: "Vielleicht wurde sie gelöscht.",
    },
    updated: "Zuletzt aktualisiert: {date}",
    privacy: {
      title: "Datenschutz",
      description: "Was StepCast speichert, was es an andere sendet und wie du es löschst.",
      sections: [
        {
          title: "Während du aufnimmst",
          text: [
            "Die Aufnahme bleibt in deinem Browser. StepCast lädt das Video nie hoch.",
            "Um die Anleitung zu schreiben, werden bis zu 24 Screenshots und deine Erklärung über unseren Server an die Gemini API von Google gesendet. Unser Server leitet sie nur weiter und speichert sie nicht. Google verarbeitet sie nach den <gemini>Nutzungsbedingungen der Gemini API</gemini>. Bei kostenloser Nutzung kann dazu gehören, dass sie geprüft und zum Lernen verwendet werden. Nimm keine Passwörter oder vertraulichen Dinge auf.",
            "In Chrome und Edge nutzen Live-Untertitel die Spracherkennung des Browsers, die den Ton möglicherweise an Google oder Microsoft sendet.",
          ],
        },
        {
          title: "Während du bearbeitest",
          text: [
            "Entwürfe werden nur in deinem Browser gespeichert. Beim Umschreiben, beim Übersetzen und beim Erstellen eines Videos mit KI-Stimme wird der Text der Anleitung an Gemini gesendet. Wenn du einen Bereich ausblendest, werden seine Pixel auf deinem Computer ersetzt, bevor etwas veröffentlicht wird.",
          ],
        },
        {
          title: "Wenn du veröffentlichst",
          text: [
            "Text und Screenshots der Anleitung werden in unserer Datenbank (Supabase) gespeichert und von unserem Hoster (Vercel) ausgeliefert. Alle, die den Link haben, können sie sehen. Wir bitten Suchmaschinen, veröffentlichte Anleitungen nicht aufzunehmen. Deine gesprochene Erklärung wird nicht veröffentlicht.",
            "Du kannst eine Anleitung jederzeit unter „Meine Anleitungen“ löschen. Wenn du jemandem ihren privaten Bearbeitungslink gibst, kann diese Person sie ebenfalls ändern oder löschen. Kopien ihrer Screenshots können noch bis zu 5 Minuten in unserem Auslieferungsnetz bleiben, und in den Browsern von Leuten, die sie schon geöffnet haben.",
          ],
        },
        {
          title: "Wenn du eine Anleitung liest",
          text: [
            "Wir zählen Aufrufe und Antworten auf „Hat dir das geholfen?“ nur als Summen. Dabei wird nichts darüber gespeichert, wer du bist, und es gibt keine Werbe- oder Tracking-Cookies.",
          ],
        },
        {
          title: "Wenn du eine Sprache auswählst",
          text: [
            "Die Sprache, die du für die Website auswählst, bleibt bis zu einem Jahr in einem Cookie in deinem Browser. Sonst steht nichts darin.",
          ],
        },
        {
          title: "Wenn du dich anmeldest",
          text: [
            "Wir erhalten von Google oder GitHub deinen Namen, dein Bild und deine Kontonummer, aber nicht deine E-Mail-Adresse oder dein Passwort. Name und Bild bleiben bis zu 60 Tage in einem Cookie in deinem Browser. Deine Kontonummer wird bei den Anleitungen gespeichert, die du veröffentlichst, damit sie in deiner Liste erscheinen.",
          ],
        },
        {
          title: "Schutz vor Missbrauch",
          text: [
            "Um zu begrenzen, wie oft der Dienst genutzt werden kann, zählen wir Anfragen anhand einer mit einem geheimen Schlüssel unkenntlich gemachten Form deiner Netzwerkadresse oder, wenn du angemeldet bist, deiner Kontonummer und löschen diese Zählungen nach etwa einem Tag. Auch unser Hoster speichert für kurze Zeit technische Protokolle.",
          ],
        },
        {
          title: "Fragen",
          text: [
            "Frag auf <issues>GitHub</issues>. Beiträge dort sind öffentlich, also schreib nichts Persönliches hinein.",
          ],
        },
      ],
    },
    terms: {
      title: "Nutzungsbedingungen",
      description: "Die Regeln für die Nutzung von StepCast.",
      sections: [
        {
          title: "Deine Anleitungen gehören dir",
          text: [
            "Du behältst alle Rechte an dem, was du erstellst. Wenn du eine Anleitung veröffentlichst, erlaubst du StepCast, sie zu speichern und allen zu zeigen, die ihren Link öffnen, bis du sie löschst.",
          ],
        },
        {
          title: "Was du nicht veröffentlichen darfst",
          list: [
            "Private Informationen anderer Leute oder Bildschirme, die du nicht teilen darfst",
            "Rechtswidriges, Hasserfülltes oder Täuschendes, zum Beispiel gefälschte Anmeldehinweise",
            "Inhalte, die die Rechte anderer verletzen",
          ],
        },
        {
          title: "Prüfe, was die KI schreibt",
          text: [
            "Schritte, Übersetzungen und Hinweise auf private Daten kommen von einer KI und können falsch oder unvollständig sein. Lies eine Anleitung, bevor du sie veröffentlichst.",
          ],
        },
        {
          title: "Der Dienst",
          text: [
            "StepCast ist kostenlos und wird so angeboten, wie es ist, ohne Garantien. Die Nutzung ist begrenzt, der Dienst kann sich ändern oder eingestellt werden, und Anleitungen, die gegen diese Regeln verstoßen, können entfernt werden. Exportiere alles, was du nicht verlieren darfst.",
          ],
        },
        {
          title: "Eine Anleitung melden",
          text: ["Eröffne auf <issues>GitHub</issues> ein Issue mit dem Link. Issues sind öffentlich."],
        },
      ],
    },
    sample: {
      title: "Deine erste Anleitung mit StepCast",
      summary: "Nimm eine Aufgabe einmal auf, prüfe, was die KI geschrieben hat, und teile die Anleitung als Link.",
      steps: [
        {
          title: "Neue Anleitung beginnen",
          text: "Wähle oben auf einer beliebigen Seite **Neue Anleitung**. Du brauchst kein Konto.",
        },
        {
          title: "Aufgabe aufnehmen",
          text: "Wähle die Sprache, in der du sprichst, und die Sprache der Anleitung, dann **Aufnahme starten**. Erledige die Aufgabe einmal, während du sie erklärst.",
          tip: "Du hast schon ein Video? Dann wähle **Video hochladen**.",
        },
        {
          title: "Schritte prüfen",
          text: "Du kannst jeden Satz und jeden Screenshot ändern. Klicke auf einen Screenshot, um den roten Kreis zu verschieben, oder wähle **Private Daten ausblenden** und ziehe über alles, was niemand sehen soll.",
        },
        {
          title: "Anleitung übersetzen",
          text: "Öffne **Mit KI umschreiben**, wähle eine Sprache und dann **Übersetzen**, um die ganze Anleitung zu übersetzen. Namen von Schaltflächen bleiben so, wie sie auf dem Bildschirm stehen.",
        },
        {
          title: "Link teilen",
          text: "Wähle **Link veröffentlichen**. Alle, die den Link haben, können die Anleitung lesen, und du kannst sie später bearbeiten, ohne dass sich der Link ändert.",
        },
      ],
    },
    demo: {
      title: "Demo-Anleitung (GEMINI_API_KEY hinzufügen für echte KI)",
      summary:
        "Dieser Platzhalter zeigt, wie eine erstellte Anleitung aussieht. Mit einem GEMINI_API_KEY entstehen echte Schritte.",
      step: "Schritt {n}: Aktion beschreiben",
      text: "Hier beschreibt Gemini genau, was angeklickt wurde, mit den **Namen**, die auf dem Bildschirm zu sehen sind.",
      tip: "Du kannst jeden Schritt bearbeiten, Screenshots austauschen und auf ein Bild klicken, um einen Kreis zu setzen.",
    },
  },
};

export default de;
