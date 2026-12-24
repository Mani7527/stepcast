// French: "vous". The spaces before : ; ? ! and inside « » are non-breaking ones. What each text is for: en.ts.

import type { Dictionary } from "./en";

const fr: Dictionary = {
  ui: {
    common: {
      language: "Langue",
      close: "Fermer",
      cancel: "Annuler",
      edit: "Modifier",
      delete: "Supprimer",
      tryAgain: "Réessayer",
      copyLink: "Copier le lien",
      copyFailed: "La copie automatique a échoué. Sélectionnez le lien et copiez-le.",
      copyEditLink: "Copier le lien privé de modification",
      editLinkCopied:
        "Lien privé de modification copié. Toute personne qui l’a peut modifier ou supprimer ce guide : gardez-le pour vous.",
      editLinkNotCopied:
        "La copie automatique a échoué. Sélectionnez ce lien privé de modification et copiez-le. Toute personne qui l’a peut modifier ou supprimer ce guide, gardez-le pour vous :",
      newGuide: "Nouveau guide",
      myGuides: "Mes guides",
      untitled: "Guide sans titre",
      screenshot: "Capture d’écran de l’étape {n}",
      editNamed: "Modifier « {title} »",
      deleteNamed: "Supprimer « {title} »",
      confirmDelete: "Supprimer « {title} » ? Le guide sera supprimé définitivement et son lien ne fonctionnera plus pour personne.",
      forgets: "Si vous ne visitez pas StepCast pendant une semaine, ce navigateur peut effacer ce qu’il a enregistré.",
    },
    account: {
      signIn: "Se connecter",
      signOut: "Se déconnecter",
      menu: "Compte : {name}",
    },
    guide: {
      steps: { one: "{n} étape", other: "{n} étapes" },
      published: "{steps}, publié le {date}",
      updated: "{steps}, mis à jour le {date}",
      failed: "Impossible de charger ce guide",
      failedText: "Un problème est survenu de notre côté. Réessayez dans un instant.",
      home: "Accueil",
    },
    player: {
      role: "visite guidée",
      noScreenshot: "Cette étape n’a pas de capture d’écran.",
      play: "Lecture",
      pause: "Pause",
      replay: "Revoir",
      readAloud: "Lire à voix haute",
      stopReading: "Arrêter la voix",
      position: "{n} sur {total}",
      back: "Précédent",
      next: "Suivant",
      noVoice: "Cet appareil n’a pas de voix pour cette langue : {language}.",
      voiceFailed: "La voix ne fonctionne pas pour le moment.",
    },
    reactions: {
      question: "Ce guide vous a-t-il été utile ?",
      yes: "Oui",
      no: "Non",
      thanks: "Merci pour votre réponse.",
    },
    share: {
      open: "Me guider pas à pas",
      walkthrough: "Visite guidée",
      pdf: "Enregistrer en PDF",
      loadingPdf: "Chargement des captures…",
      copied: "Lien copié",
      missing: {
        one: "{n} capture n’a pas pu être chargée. Créer le PDF sans elle ?",
        other: "{n} captures n’ont pas pu être chargées. Créer le PDF sans elles ?",
      },
    },
    video: {
      title: "Exporter en vidéo",
      intro:
        "Chaque étape devient une scène qui zoome sur l’endroit où cliquer, avec des sous-titres. La vidéo est créée sur votre ordinateur ; pour la voix, le texte des étapes est envoyé à Google Gemini.",
      voice: "Voix",
      kore: "Kore (claire, assurée)",
      aoede: "Aoede (légère, détendue)",
      puck: "Puck (enjouée)",
      charon: "Charon (grave, informative)",
      silent: "Sans voix, sous-titres seulement",
      progress: "{doing} : {percent}",
      starting: "Démarrage",
      recording: "Enregistrement de la voix",
      making: "Création de la vidéo",
      ready: "Votre vidéo est prête.",
      make: "Créer la vidéo",
      download: "Télécharger la vidéo",
    },
    library: {
      signInFailed: "La connexion a échoué. Réessayez.",
      signInCancelled: "La connexion a été annulée.",
      signInWhy:
        "Connectez-vous pour retrouver vos guides sur tous vos appareils. Vous n’avez pas besoin de compte pour publier.",
      continueWith: "Continuer avec {provider}",
      loading: "Chargement de vos guides…",
      emptyTitle: "Aucun guide publié pour l’instant",
      emptyText: "Les guides que vous publiez s’affichent ici, pour que vous puissiez les modifier ou les retirer.",
      toAdd: {
        one: "Ce navigateur contient {n} guide qui n’est pas encore dans votre compte.",
        other: "Ce navigateur contient {n} guides qui ne sont pas encore dans votre compte.",
      },
      add: "Ajouter à mon compte",
      added: { one: "{n} guide ajouté à votre compte.", other: "{n} guides ajoutés à votre compte." },
      nothingToAdd: "Rien à ajouter : ces guides ont été supprimés ou sont dans un autre compte.",
      deleted: "« {title} » a été supprimé. Son lien ne fonctionne plus.",
      published: "Publié le {date}",
      updated: "Mis à jour le {date}",
      views: "Vues",
      helpful: "Utile",
      noAnswers: "Aucune réponse",
      share: "{percent} sur {n}",
    },
    published: {
      title: "Guides publiés de ce navigateur",
      deleting: "Suppression…",
      deleted:
        "« {title} » a été supprimé. Son lien ne fonctionne plus. Des copies de ses captures peuvent rester en cache jusqu’à 5 minutes, et dans le navigateur des personnes qui l’ont déjà ouvert.",
      remove: "Retirer de cette liste (le lien reste actif)",
      removeNamed: "Retirer « {title} » de cette liste",
      copyEditNamed: "Copier le lien privé de modification de « {title} »",
      confirmRemove:
        "Retirer « {title} » de cette liste ? Son lien restera actif, et ce navigateur oubliera sa clé de suppression. Vous ne pourrez alors plus le modifier ou le supprimer qu’avec son lien privé de modification.",
      removed: "« {title} » a été retiré de cette liste. Son lien reste actif.",
      note:
        "Cette liste est enregistrée uniquement dans ce navigateur, avec les clés qui vous permettent de modifier ou de supprimer chaque lien. Si vous effacez les données de ce site, seul le lien privé de modification d’un guide vous le permettra encore. « Supprimer » désactive un lien ; ✕ le retire seulement de cette liste.",
    },
    studio: {
      intro:
        "Partagez un onglet ou une fenêtre, faites la tâche une fois en l’expliquant à voix haute, puis arrêtez l’enregistrement. StepCast choisit les captures clés et rédige le guide.",
      topic: "Que voulez-vous montrer ? (facultatif)",
      topicExample: "Ex. : Créer un dépôt GitHub",
      speak: "Je vais parler en",
      write: "Rédiger le guide en",
      narrate: "Enregistrer ma voix",
      captions: "(les sous-titres en direct demandent Chrome ou Edge)",
      start: "Démarrer l’enregistrement",
      or: "ou",
      upload: "Importer une vidéo",
      note: "5 minutes maximum. L’enregistrement reste dans votre navigateur ; les captures clés et votre narration sont envoyées à Google Gemini pour rédiger le guide. N’enregistrez donc ni mots de passe ni données privées.",
      earlier: "Vous cherchez un guide déjà créé ? <link>Ouvrir Mes guides</link>",
      recording: "Enregistrement en cours",
      captured: { one: "capture clé enregistrée", other: "captures clés enregistrées" },
      talk: "Commencez à parler. Vos mots s’affichent ici.",
      audioOnly: "Enregistrement du son…",
      stop: "Arrêter et rédiger le guide",
      tip: "Astuce : allez dans l’onglet partagé et faites votre tâche. Revenez ici pour arrêter l’enregistrement.",
      opening: "Ouverture de votre guide…",
      reading: "Lecture de votre vidéo…",
      finding: "Recherche des moments clés de votre vidéo…",
      preparing: { one: "Préparation de {n} capture clé…", other: "Préparation de {n} captures clés…" },
      writing: "Rédaction de votre guide…",
      retry: {
        one: "Votre enregistrement est toujours là ({n} capture). Vous pouvez réessayer sans refaire l’enregistrement.",
        other: "Votre enregistrement est toujours là ({n} captures). Vous pouvez réessayer sans refaire l’enregistrement.",
      },
      discardRecording: "Supprimer l’enregistrement",
      continue: "Reprenez là où vous en étiez",
      unfinished: "{steps}, pas encore publié. Dernière modification le {date}.",
      unpublished: "{steps}, avec des changements pas encore publiés. Dernière modification le {date}.",
      showAll: "Tout afficher ({n})",
      kept: "Ces guides sont enregistrés uniquement dans ce navigateur.",
      resume: "Reprendre",
      discard: "Supprimer",
      resumeNamed: "Reprendre « {title} »",
      discardNamed: "Supprimer « {title} »",
      confirmDrop: "Supprimer « {title} » ? Ce guide n’a jamais été publié : vous ne pourrez pas le récupérer.",
      confirmDropChanges: "Supprimer vos changements dans « {title} » ? Le lien publié reste tel quel.",
      confirmStop:
        "Arrêter de modifier ce guide ? Les changements faits depuis la dernière mise à jour seront perdus ; le lien publié reste tel quel.",
      confirmDiscard:
        "Supprimer ce guide et commencer un nouvel enregistrement ? Pour le garder, publiez-le ou exportez-le d’abord.",
      confirmReplace:
        "Commencer un nouveau guide ? Votre dernier enregistrement n’est pas encore devenu un guide et sera supprimé.",
      notKept:
        "Ce navigateur n’a pas pu enregistrer vos changements. Publiez ou exportez le guide avant de quitter cette page.",
      demo: "Mode démo : la clé <code>GEMINI_API_KEY</code> n’est pas configurée sur le serveur, ces étapes ne sont donc que des exemples.",
    },
    editor: {
      heading: "Modifier le guide",
      preview: "Aperçu",
      back: "Revenir aux modifications",
      undo: "Annuler",
      redo: "Rétablir",
      rewrite: "Réécrire avec l’IA",
      simplify: "Simplifier pour les débutants",
      concise: "Raccourcir",
      detailed: "Ajouter des détails",
      fix: "Corriger la grammaire",
      translate: "Traduire en",
      chooseLanguage: "Choisir une langue",
      translateNow: "Traduire",
      export: "Exporter",
      exportVideo: "Vidéo avec voix (MP4)",
      exportHtml: "Page web (HTML)",
      startOver: "Recommencer",
      publish: "Publier le lien",
      publishNew: "Publier sous un nouveau lien",
      update: "Mettre à jour le lien",
      rewriting: "Réécriture avec l’IA…",
      translating: "Traduction en cours…",
      rewritten: "C’est fait. Utilisez Annuler si vous préfériez la version précédente.",
      publishing: "Publication…",
      updating: "Mise à jour…",
      hiding: "Masquage…",
      hidden: "Masqué. Ces pixels ont été effacés de la capture, pas seulement recouverts.",
      hideFailed: "Impossible de modifier cette capture. Retirez-la ou choisissez-en une autre.",
      flags: {
        one: "<b>{n} information privée est peut-être visible :</b> {details}. Elle est encadrée sur les captures ci-dessous. L’IA peut en manquer, alors vérifiez aussi vous-même.",
        other:
          "<b>{n} informations privées sont peut-être visibles :</b> {details}. Elles sont encadrées sur les captures ci-dessous. L’IA peut en manquer, alors vérifiez aussi vous-même.",
      },
      privateDetail: "information privée",
      hiddenBefore: "un élément que vous aviez masqué",
      hideAll: "Tout masquer",
      keepAll: "Laisser visible",
      confirmFlags: {
        one: "{n} information privée est peut-être encore visible sur les captures. Continuer quand même ?",
        other: "{n} informations privées sont peut-être encore visibles sur les captures. Continuer quand même ?",
      },
      published: "Publié.",
      publishedCopied: "Publié. Le lien est copié.",
      updated: "Mis à jour.",
      updatedCopied: "Mis à jour. Le lien est copié.",
      copyEmbed: "Copier le code d’intégration",
      embedCopied: "Code d’intégration copié. Collez-le dans le HTML de votre site.",
      embedNotCopied: "La copie automatique a échoué. Sélectionnez ce code et copiez-le :",
      anyone: "Toute personne qui a le lien peut voir le guide.",
      canChange:
        "Pour le modifier ou le retirer plus tard, ouvrez Mes guides dans ce navigateur ou utilisez son lien privé de modification.",
      inAccount: "Pour le modifier ou le retirer plus tard, ouvrez Mes guides.",
      keyNotSaved:
        "Ce navigateur n’a pas pu enregistrer la clé qui vous permet de modifier ou de supprimer ce lien plus tard. Copiez le lien privé de modification et gardez-le en lieu sûr.",
      noKey:
        "Ce lien ne pourra être ni modifié ni supprimé plus tard : la base de données du site doit être mise à jour (si ce site est le vôtre, relancez supabase.sql).",
      changed:
        "Vous avez modifié le guide depuis sa publication. Choisissez Mettre à jour le lien pour partager la dernière version.",
      unpublished: "Voici vos changements du {date}. Ils ne sont pas encore publiés.",
      seePublic: "Voir la version publique",
      usePublic: "Utiliser la version publique",
      usingPublic: "Voici la version publique. Utilisez Annuler pour retrouver la vôtre.",
      useNewer: "Utiliser la version la plus récente",
      replace: "Le remplacer par le mien",
      title: "Titre du guide",
      summary: "Résumé",
      hint: "Mettez **deux astérisques** de chaque côté du nom d’un bouton pour l’afficher en gras. Cliquez sur une capture pour déplacer son cercle rouge, ou utilisez les touches fléchées.",
      drag: "Faire glisser pour changer l’ordre",
      stepTitle: "Titre de l’étape {n}",
      stepText: "Description de l’étape {n}",
      stepTip: "Conseil pour l’étape {n}",
      describe: "Décrivez cette étape…",
      addTip: "Ajouter un conseil (facultatif)",
      moveUp: "Monter",
      moveDown: "Descendre",
      moveUpStep: "Monter l’étape {n}",
      moveDownStep: "Descendre l’étape {n}",
      deleteStep: "Supprimer l’étape {n}",
      moveRing: "Capture d’écran de l’étape {n}. Utilisez les touches fléchées pour déplacer le cercle rouge.",
      changeScreenshot: "Changer la capture",
      addScreenshot: "Ajouter une capture",
      removeScreenshot: "Retirer la capture",
      removeRing: "Retirer le cercle",
      hide: "Masquer des infos privées",
      doneHiding: "Terminer le masquage",
      hideHint: "Faites glisser la souris sur un nom, un e-mail ou un numéro de la capture pour l’effacer.",
      addBelow: "Ajouter une étape dessous",
      addStep: "Ajouter une étape",
      newStep: "Nouvelle étape",
      transcript: "Transcription de la narration",
    },
    errors: {
      unknown: "Un problème est survenu. Réessayez.",
      offline: "Impossible de joindre StepCast. Vérifiez votre connexion et réessayez.",
      server: { other: "Erreur du serveur ({n}). Réessayez dans un instant." },
      waitMinutes: {
        one: "Trop de demandes. Attendez {n} minute, puis réessayez.",
        other: "Trop de demandes. Attendez {n} minutes, puis réessayez.",
      },
      waitSeconds: {
        one: "Trop de demandes. Attendez {n} seconde, puis réessayez.",
        other: "Trop de demandes. Attendez {n} secondes, puis réessayez.",
      },
      badRequest: "Cette demande n’était pas valide. Rechargez la page et réessayez.",
      cantRecord:
        "Ce navigateur ne permet pas d’enregistrer l’écran. Utilisez Chrome, Edge, Firefox ou Safari sur ordinateur, ou importez une vidéo.",
      sharingStopped:
        "Le partage d’écran s’est arrêté avant le début de l’enregistrement. Recommencez quand vous voulez.",
      screenBlocked:
        "Votre ordinateur n’a pas laissé ce navigateur enregistrer l’écran. Sur un Mac, autorisez-le dans Réglages Système, sous Confidentialité et sécurité, puis redémarrez le navigateur.",
      micBlocked: "Le micro est bloqué, cet enregistrement n’a donc pas de narration.",
      noPicture: "Impossible d’afficher l’écran partagé. Recommencez.",
      noScreenshots: "Aucune capture n’a été enregistrée. Essayez d’enregistrer quelques secondes de plus.",
      videoFormat: "Votre navigateur ne peut pas lire ce format vidéo.",
      aiBusy: "Le service d’IA est occupé pour le moment. Réessayez dans une minute.",
      aiEmpty: "L’IA n’a rien renvoyé. Elle a peut-être refusé ce qui est affiché à l’écran.",
      aiRefused: "Le service d’IA n’a pas pu traiter cette demande. Réessayez avec un enregistrement plus court.",
      aiMixedUp: "L’IA s’est trompée dans les étapes. Réessayez.",
      aiNoSteps: "L’IA n’a trouvé aucune étape dans cet enregistrement. Réessayez ou enregistrez plus longtemps.",
      noAiKey: "Pour réécrire avec l’IA, la clé GEMINI_API_KEY doit être configurée sur le serveur.",
      chooseLanguage: "Choisissez une langue pour la traduction.",
      cantMakeVideo:
        "Ce navigateur ne peut pas créer de fichiers vidéo. Utilisez une version récente de Chrome, Edge ou Safari sur ordinateur.",
      cantAddSound: "Ce navigateur ne peut pas ajouter de son à une vidéo. Choisissez « Sans voix, sous-titres seulement ».",
      noVoiceKey: "Pour la voix par IA, la clé GEMINI_API_KEY doit être configurée sur le serveur.",
      nothingToRead: "Il n’y a rien à lire à voix haute.",
      voiceLimit:
        "La voix par IA a atteint sa limite pour le moment. Réessayez plus tard, ou créez la vidéo avec les sous-titres seulement.",
      voiceBusy:
        "La voix par IA ne répond pas. Réessayez dans une minute, ou créez la vidéo avec les sous-titres seulement.",
      emptyGuide: "Le guide est vide. Ajoutez un titre et au moins une étape.",
      titleTooLong: { other: "Le titre est trop long. Limitez-le à {n} caractères." },
      summaryTooLong: { other: "Le résumé est trop long. Limitez-le à {n} caractères." },
      stepTooLong: { other: "L’étape {n} est trop longue. Raccourcissez son titre, sa description ou son conseil." },
      tooManySteps: { other: "Il y a trop d’étapes. Un guide peut en avoir {n} au maximum." },
      tooLarge: "Ce guide est trop volumineux pour être publié. Retirez quelques captures et réessayez.",
      notFound: "Guide introuvable.",
      notYours: "Guide introuvable, ou publié depuis un autre navigateur ou un autre compte.",
      changedElsewhere: "Ce guide a été modifié ailleurs depuis que vous l’avez ouvert.",
      cantLoad: "Impossible de charger le guide. Réessayez dans un instant.",
      cantSave: "Impossible d’enregistrer le guide. Réessayez dans un instant.",
      storageFull: "L’espace de stockage est plein. Il n’est pas possible d’enregistrer de guides pour le moment.",
      storageSetup:
        "Le stockage des guides de ce site n’est pas bien configuré. Si ce site est le vôtre, le journal du serveur indique ce qu’il faut corriger.",
      signInFirst: "Connectez-vous pour utiliser votre bibliothèque.",
      noProvider: "Cette méthode de connexion n’est pas disponible.",
    },
  },

  pages: {
    site: {
      title: "StepCast : transformez un enregistrement d’écran en guide étape par étape",
      description:
        "Enregistrez votre écran une fois en expliquant. StepCast choisit les captures clés et rédige un guide que vous pouvez modifier, traduire, partager et exporter en vidéo commentée.",
      skip: "Aller au contenu",
      nav: "Navigation principale",
      example: "Exemple",
      tagline: "StepCast. Montrez-le une fois, partagez le guide.",
      privacy: "Confidentialité",
      terms: "Conditions",
      source: "Code source",
    },
    home: {
      title: "Montrez-le une fois. Partagez le guide.",
      intro:
        "Enregistrez votre écran en expliquant une tâche. StepCast en fait un guide étape par étape avec des captures d’écran, prêt à modifier, traduire et partager.",
      record: "Enregistrer un guide",
      example: "Voir l’exemple",
      free: "Gratuit et sans compte. L’enregistrement fonctionne dans les navigateurs sur ordinateur.",
      abilitiesTitle: "Moins de temps sur les captures, plus de temps pour expliquer",
      abilities: [
        {
          title: "Garde les captures qui comptent",
          text: "Votre navigateur compare les images pendant l’enregistrement et garde les moments où l’écran a changé. La vidéo elle-même n’est jamais envoyée.",
        },
        {
          title: "Rédige les étapes et trouve le bouton",
          text: "L’IA lit les captures avec votre narration, rédige chaque étape avec le nom exact du bouton et place le cercle rouge à l’endroit où cliquer.",
        },
        {
          title: "Efface les données privées pour de bon",
          text: "Elle signale les e-mails, numéros de téléphone et clés qu’elle remarque. Faites glisser la souris sur tout le reste. Les pixels sont remplacés : il ne reste rien à récupérer dessous.",
        },
        {
          title: "Reste à jour",
          text: "Quand un écran change, modifiez le guide déjà publié. Le lien, la version intégrée et l’aperçu affichent tous la nouvelle version.",
        },
      ],
      languagesTitle: "Parlez une langue, publiez dans une autre",
      languages: {
        other:
          "Parlez et rédigez dans l’une des {n} langues proposées, puis traduisez un guide terminé sans refaire l’enregistrement.",
      },
      outputsTitle: "Mettez-le là où l’on pose la question",
      outputs: [
        {
          title: "Lien",
          text: "Une page rapide avec une carte d’aperçu, une visite guidée étape par étape et la question « ce guide vous a-t-il été utile ? ».",
        },
        {
          title: "Intégration",
          text: "Collez une ligne de code pour placer la visite guidée dans un centre d’aide, un wiki ou un cours.",
        },
        {
          title: "Vidéo commentée",
          text: "Un MP4 qui zoome sur chaque clic, avec des sous-titres et une voix par IA dans la langue du guide.",
        },
        { title: "PDF, HTML ou Markdown", text: "Pour imprimer, archiver ou compléter la documentation que vous avez déjà." },
      ],
      closingTitle: "Qu’est-ce qu’on vous demande sans arrêt ?",
      closing: "Enregistrez la réponse maintenant. La prochaine personne recevra un lien.",
    },
    card: {
      alt: "StepCast : montrez-le une fois, partagez le guide",
      line1: "Montrez-le une fois.",
      line2: "Partagez le guide.",
      text: "Transformez un enregistrement d’écran en guide étape par étape",
    },
    example: { title: "Guide d’exemple", description: "Voici à quoi ressemble un guide publié avec StepCast." },
    studio: {
      description: "Enregistrez votre écran ou importez une vidéo, et obtenez un guide étape par étape à modifier.",
    },
    notFound: {
      title: "Page introuvable",
      text: "Il n’y a rien à cette adresse.",
      home: "Aller à la page d’accueil",
    },
    guide: {
      notFoundTitle: "Guide introuvable",
      notFound: "Ce guide n’est pas ici",
      notFoundText: "Le lien est peut-être mal écrit, ou la personne qui a publié ce guide l’a supprimé.",
      make: "Créer votre propre guide",
      what: "Qu’est-ce que StepCast ?",
      madeWith: "Créé avec <link>StepCast</link>",
      cardAlt: "Aperçu d’un guide étape par étape créé avec StepCast",
    },
    embed: {
      title: "Guide",
      open: "Ouvrir le guide complet dans StepCast",
      notFoundText: "La personne qui l’a publié l’a peut-être supprimé.",
    },
    updated: "Dernière mise à jour : {date}",
    privacy: {
      title: "Confidentialité",
      description: "Ce que StepCast enregistre, ce qu’il envoie à d’autres services et comment le supprimer.",
      sections: [
        {
          title: "Pendant l’enregistrement",
          text: [
            "L’enregistrement reste dans votre navigateur. StepCast n’envoie jamais la vidéo.",
            "Pour rédiger le guide, jusqu’à 24 captures et votre narration passent par notre serveur vers l’API Gemini de Google. Notre serveur les transmet et ne les conserve pas. Google les traite selon les <gemini>conditions de l’API Gemini</gemini> qui, pour l’usage gratuit, peuvent inclure leur examen et leur utilisation pour l’apprentissage. N’enregistrez ni mots de passe ni rien de confidentiel.",
            "Dans Chrome et Edge, les sous-titres en direct utilisent la reconnaissance vocale du navigateur, qui peut envoyer le son à Google ou à Microsoft.",
          ],
        },
        {
          title: "Pendant les modifications",
          text: [
            "Les brouillons sont enregistrés uniquement dans votre navigateur. Réécrire, traduire ou créer une vidéo avec une voix par IA envoie le texte du guide à Gemini. Masquer une zone remplace ses pixels sur votre ordinateur avant toute publication.",
          ],
        },
        {
          title: "Quand vous publiez",
          text: [
            "Le texte et les captures du guide sont enregistrés dans notre base de données (Supabase) et diffusés par notre hébergeur (Vercel). Toute personne qui a le lien peut les voir. Nous demandons aux moteurs de recherche de ne pas afficher les guides publiés. Votre narration n’est pas publiée.",
            "Vous pouvez supprimer un guide à tout moment depuis Mes guides. Si vous donnez son lien privé de modification à quelqu’un, cette personne pourra aussi le modifier ou le supprimer. Des copies de ses captures peuvent rester dans notre réseau de diffusion jusqu’à 5 minutes, et dans le navigateur des personnes qui l’ont déjà ouvert.",
          ],
        },
        {
          title: "Quand vous lisez un guide",
          text: [
            "Nous comptons les vues et les réponses à « ce guide vous a-t-il été utile ? » sous forme de totaux. Rien sur votre identité n’est enregistré avec elles, et il n’y a aucun cookie publicitaire ou de suivi.",
          ],
        },
        {
          title: "Si vous choisissez une langue",
          text: [
            "La langue que vous choisissez pour le site est gardée dans un cookie de votre navigateur pendant un an au maximum. Il ne contient rien d’autre.",
          ],
        },
        {
          title: "Si vous vous connectez",
          text: [
            "Google ou GitHub nous transmet votre nom, votre photo et votre numéro de compte, mais ni votre adresse e-mail ni votre mot de passe. Votre nom et votre photo sont gardés dans un cookie de votre navigateur pendant 60 jours au maximum. Votre numéro de compte est enregistré avec les guides que vous publiez, pour qu’ils apparaissent dans votre liste.",
          ],
        },
        {
          title: "Prévention des abus",
          text: [
            "Pour limiter l’utilisation du service, nous comptons les demandes à partir d’une version de votre adresse réseau (ou de votre numéro de compte si vous êtes connecté) brouillée avec une clé secrète, et nous effaçons ces compteurs au bout d’un jour environ. Notre hébergeur garde aussi des journaux techniques pendant une courte durée.",
          ],
        },
        {
          title: "Questions",
          text: [
            "Posez-les sur <issues>GitHub</issues>. Les messages y sont publics, n’y mettez donc pas d’informations personnelles.",
          ],
        },
      ],
    },
    terms: {
      title: "Conditions",
      description: "Les règles d’utilisation de StepCast.",
      sections: [
        {
          title: "Vos guides vous appartiennent",
          text: [
            "Vous gardez tous les droits sur ce que vous créez. En publiant un guide, vous autorisez StepCast à l’enregistrer et à le montrer à toute personne qui ouvre son lien, jusqu’à ce que vous le supprimiez.",
          ],
        },
        {
          title: "Ce qu’il ne faut pas publier",
          list: [
            "Des informations privées sur d’autres personnes, ou des écrans que vous n’avez pas le droit de partager",
            "Tout contenu illégal, haineux ou destiné à tromper, comme de fausses instructions de connexion",
            "Du contenu qui porte atteinte aux droits d’autrui",
          ],
        },
        {
          title: "Vérifiez ce que l’IA écrit",
          text: [
            "Les étapes, les traductions et les suggestions de confidentialité sont produites par une IA et peuvent être fausses ou incomplètes. Relisez un guide avant de le publier.",
          ],
        },
        {
          title: "Le service",
          text: [
            "StepCast est gratuit et fourni tel quel, sans garantie. Son utilisation est limitée, il peut changer ou s’arrêter, et les guides qui enfreignent ces règles peuvent être retirés. Exportez tout ce que vous ne pouvez pas vous permettre de perdre.",
          ],
        },
        {
          title: "Signaler un guide",
          text: ["Ouvrez un ticket sur <issues>GitHub</issues> avec son lien. Les tickets sont publics."],
        },
      ],
    },
    sample: {
      title: "Créer votre premier guide avec StepCast",
      summary: "Enregistrez une tâche une fois, vérifiez ce que l’IA a écrit et partagez le tout avec un lien.",
      steps: [
        {
          title: "Commencer un nouveau guide",
          text: "Choisissez **Nouveau guide** en haut de n’importe quelle page. Vous n’avez pas besoin de compte.",
        },
        {
          title: "Enregistrer la tâche",
          text: "Choisissez la langue que vous allez parler et celle du guide, puis **Démarrer l’enregistrement**. Faites la tâche une fois en l’expliquant.",
          tip: "Vous avez déjà une vidéo ? Choisissez plutôt **Importer une vidéo**.",
        },
        {
          title: "Vérifier les étapes",
          text: "Chaque phrase et chaque capture peut être changée. Cliquez sur une capture pour déplacer le cercle rouge, ou choisissez **Masquer des infos privées** et faites glisser la souris sur ce que personne ne doit voir.",
        },
        {
          title: "Traduire le guide",
          text: "Ouvrez **Réécrire avec l’IA**, choisissez une langue, puis **Traduire** pour traduire tout le guide. Les noms des boutons restent tels qu’ils apparaissent à l’écran.",
        },
        {
          title: "Partager le lien",
          text: "Choisissez **Publier le lien**. Toute personne qui a le lien peut lire le guide, et vous pouvez le modifier plus tard sans changer le lien.",
        },
      ],
    },
    demo: {
      title: "Guide de démonstration (ajoutez GEMINI_API_KEY pour la vraie IA)",
      summary:
        "Cet exemple montre à quoi ressemble un guide généré. Configurez GEMINI_API_KEY pour obtenir de vraies étapes.",
      step: "Étape {n} : décrire l’action",
      text: "Gemini décrira ici précisément l’endroit du clic, avec les **noms** visibles à l’écran.",
      tip: "Vous pouvez modifier chaque étape, changer les captures et cliquer sur une image pour ajouter un cercle.",
    },
  },
};

export default fr;
