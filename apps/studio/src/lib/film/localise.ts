import type { Locale } from '../i18n/locales';

/**
 * The concept films in the viewer's language. A film's own words (persona, steps, prompt, outputs and so on) come from its spec, which a
 * model writes in that language. The film engine (config/scenarios/app/film-engine.js) has a few fixed words of its own: the Copilot
 * app's labels, the Office ribbons, the defaults of the opening motifs and the tags of the result. The engine is a fixed, generated file,
 * so those words are swapped in its source by exact replacements, each of which must occur exactly as often as expected: a changed engine
 * fails loudly rather than playing partly in English. Product names (Copilot, Copilot Cowork, Cowork, Work IQ, Word, Excel, PowerPoint)
 * stay. The end card's line is not here: the Studio sets it from the spec before the engine is localised.
 */

/** The languages with their own film words; the English ones play the engine as it is. */
export type FilmLocale = 'de-DE' | 'es-ES' | 'fr-CA' | 'fr-FR' | 'it-IT' | 'nl-NL' | 'ja-JP' | 'ko-KR' | 'zh-CN' | 'he-IL' | 'ar-AE';

/** The engine's fixed words as it has them, by id. {decider}, {n} and {count} stand for what the engine fills in. */
export const FILM_UI_EN = {
  // Act 1: the work today, by hand (the motifs' words are defaults, for a spec without labels of its own)
  today: 'TODAY', deadlineMissed: 'Deadline missed', draftV7: 'Draft v7', rework: 'REWORK',
  colItem: 'Item', colSource: 'Source', colCheck: 'Check', colStatus: 'Status',
  markCheck: 'Check', markMismatch: 'Mismatch', markMissing: 'Missing',
  inbox: 'Inbox', overdue: 'Overdue', thisMonth: 'This month', deadline: 'Deadline',
  dayMon: 'M', dayTue: 'T', dayWed: 'W', dayThu: 'T', dayFri: 'F', daySat: 'S', daySun: 'S', fullStop: '.',
  // Act 2: the Copilot app's home screen
  navHome: 'Home', navCode: 'Code', navNew: 'New', navSearch: 'Search', navLibrary: 'Library',
  navAutomations: 'Automations', navPlugins: 'Plugins', navAgents: 'Agents', navWorkspaces: 'Workspaces',
  pinned: 'Pinned', projects: 'Projects', work: 'Work',
  greeting: 'Hi, what can I help you with?', startTask: 'Start a task', chat: 'Chat', auto: 'Auto',
  tryNext: 'Try these next', showMore: 'Show more',
  tryStatus: 'Schedule my weekly status report', tryReplies: 'Draft replies for Teams and email', tryDeck: 'Make a pitch deck in PowerPoint',
  // Act 2: the task
  reading: 'Reading',
  wordDocument: 'Word document', excelWorkbook: 'Excel workbook', pptPresentation: 'PowerPoint presentation',
  htmlPage: 'HTML page', emailDraft: 'Email draft', data: 'Data',
  readyToSend: 'Ready to send for review', to: 'To:', subject: 'Subject:', send: 'Send', edit: 'Edit', sentTo: 'Sent to the {decider}',
  messageCowork: 'Message Cowork', aiNote: 'AI-generated content may be incorrect',
  workspace: 'Workspace', steps: 'Steps', output: 'Output', updatedJustNow: 'Updated just now',
  // Act 2: the Office panes
  openInWord: 'Open in Word', openInExcel: 'Open in Excel', openInPowerPoint: 'Open in PowerPoint', share: 'Share',
  ribFile: 'File', ribHome: 'Home', ribInsert: 'Insert', ribLayout: 'Layout', ribReferences: 'References', ribReview: 'Review',
  ribView: 'View', ribHelp: 'Help', ribShare: 'Share', ribPageLayout: 'Page Layout', ribFormulas: 'Formulas', ribData: 'Data',
  ribDraw: 'Draw', ribDesign: 'Design', ribTransitions: 'Transitions', ribAnimations: 'Animations', ribSlideShow: 'Slide Show',
  draftNote: 'Draft for review. Every figure and statement is linked to its source.',
  summary: 'Summary', detail: 'Detail', sources: 'Sources', overview: 'Overview', slideOf: '{n} of {count}',
  // Act 3: the result
  withCowork: 'WITH COPILOT COWORK', goalRevenue: 'Increase revenue', goalCosts: 'Reduce costs', goalRisks: 'Manage risks',
} as const;

type FilmUiId = keyof typeof FILM_UI_EN;
type Table = Record<FilmUiId, string>;

/** The ids of the engine's translatable words. */
export const FILM_UI_IDS: readonly string[] = Object.keys(FILM_UI_EN);

// Office's own labels where Microsoft 365 has them, short enough for the same boxes as the English: a file type too long for an output
// card names the kind of file alone (its tile shows the app), and a hyphen that would break a word across lines does not break (\u2011).
const deDE: Table = {
  today: 'HEUTE', deadlineMissed: 'Frist verpasst', draftV7: 'Entwurf v7', rework: 'NACHARBEIT',
  colItem: 'Posten', colSource: 'Quelle', colCheck: 'Prüfung', colStatus: 'Status',
  markCheck: 'Prüfen', markMismatch: 'Abweichung', markMissing: 'Fehlt',
  inbox: 'Posteingang', overdue: 'Überfällig', thisMonth: 'Dieser Monat', deadline: 'Frist',
  dayMon: 'M', dayTue: 'D', dayWed: 'M', dayThu: 'D', dayFri: 'F', daySat: 'S', daySun: 'S', fullStop: '.',
  navHome: 'Start', navCode: 'Code', navNew: 'Neu', navSearch: 'Suchen', navLibrary: 'Bibliothek',
  navAutomations: 'Automatisierungen', navPlugins: 'Plug-ins', navAgents: 'Agents', navWorkspaces: 'Arbeitsbereiche',
  pinned: 'Angeheftet', projects: 'Projekte', work: 'Arbeit',
  greeting: 'Hallo, wobei kann ich Ihnen helfen?', startTask: 'Aufgabe starten', chat: 'Chat', auto: 'Automatisch',
  tryNext: 'Als Nächstes ausprobieren', showMore: 'Mehr anzeigen',
  tryStatus: 'Wöchentlichen Statusbericht planen', tryReplies: 'Antworten für Teams und E\u2011Mail entwerfen', tryDeck: 'Pitch-Deck in PowerPoint erstellen',
  reading: 'Wird gelesen',
  wordDocument: 'Word-Dokument', excelWorkbook: 'Excel-Arbeitsmappe', pptPresentation: 'Präsentation',
  htmlPage: 'HTML-Seite', emailDraft: 'E-Mail-Entwurf', data: 'Daten',
  readyToSend: 'Zur Prüfung versandbereit', to: 'An:', subject: 'Betreff:', send: 'Senden', edit: 'Bearbeiten', sentTo: 'Gesendet an: {decider}',
  messageCowork: 'Nachricht an Cowork', aiNote: 'KI-generierte Inhalte können fehlerhaft sein',
  workspace: 'Arbeitsbereich', steps: 'Schritte', output: 'Ergebnisse', updatedJustNow: 'Gerade aktualisiert',
  openInWord: 'In Word öffnen', openInExcel: 'In Excel öffnen', openInPowerPoint: 'In PowerPoint öffnen', share: 'Teilen',
  ribFile: 'Datei', ribHome: 'Start', ribInsert: 'Einfügen', ribLayout: 'Layout', ribReferences: 'Referenzen', ribReview: 'Überprüfen',
  ribView: 'Ansicht', ribHelp: 'Hilfe', ribShare: 'Teilen', ribPageLayout: 'Seitenlayout', ribFormulas: 'Formeln', ribData: 'Daten',
  ribDraw: 'Zeichnen', ribDesign: 'Entwurf', ribTransitions: 'Übergänge', ribAnimations: 'Animationen', ribSlideShow: 'Bildschirmpräsentation',
  draftNote: 'Entwurf zur Prüfung. Jede Zahl und jede Aussage ist mit ihrer Quelle verknüpft.',
  summary: 'Zusammenfassung', detail: 'Details', sources: 'Quellen', overview: 'Überblick', slideOf: '{n} von {count}',
  withCowork: 'MIT COPILOT COWORK', goalRevenue: 'Umsatz steigern', goalCosts: 'Kosten senken', goalRisks: 'Risiken managen',
};

const esES: Table = {
  today: 'HOY', deadlineMissed: 'Plazo incumplido', draftV7: 'Borrador v7', rework: 'REHACER',
  colItem: 'Elemento', colSource: 'Fuente', colCheck: 'Control', colStatus: 'Estado',
  markCheck: 'Revisar', markMismatch: 'Discrepancia', markMissing: 'Falta',
  inbox: 'Bandeja de entrada', overdue: 'Vencido', thisMonth: 'Este mes', deadline: 'Plazo',
  dayMon: 'L', dayTue: 'M', dayWed: 'X', dayThu: 'J', dayFri: 'V', daySat: 'S', daySun: 'D', fullStop: '.',
  navHome: 'Inicio', navCode: 'Código', navNew: 'Nuevo', navSearch: 'Buscar', navLibrary: 'Biblioteca',
  navAutomations: 'Automatizaciones', navPlugins: 'Complementos', navAgents: 'Agentes', navWorkspaces: 'Áreas de trabajo',
  pinned: 'Anclados', projects: 'Proyectos', work: 'Trabajo',
  greeting: 'Hola, ¿en qué puedo ayudarle?', startTask: 'Iniciar una tarea', chat: 'Chat', auto: 'Automático',
  tryNext: 'Pruebe estas ideas', showMore: 'Mostrar más',
  tryStatus: 'Programar mi informe de estado semanal', tryReplies: 'Redactar respuestas para Teams y correo', tryDeck: 'Crear una presentación en PowerPoint',
  reading: 'Leyendo',
  wordDocument: 'Documento de Word', excelWorkbook: 'Libro de Excel', pptPresentation: 'Presentación',
  htmlPage: 'Página HTML', emailDraft: 'Borrador de correo', data: 'Datos',
  readyToSend: 'Listo para enviar a revisión', to: 'Para:', subject: 'Asunto:', send: 'Enviar', edit: 'Editar', sentTo: 'Enviado a: {decider}',
  messageCowork: 'Enviar un mensaje a Cowork', aiNote: 'El contenido generado por IA puede ser incorrecto',
  workspace: 'Área de trabajo', steps: 'Pasos', output: 'Resultados', updatedJustNow: 'Actualizado hace un momento',
  openInWord: 'Abrir en Word', openInExcel: 'Abrir en Excel', openInPowerPoint: 'Abrir en PowerPoint', share: 'Compartir',
  ribFile: 'Archivo', ribHome: 'Inicio', ribInsert: 'Insertar', ribLayout: 'Disposición', ribReferences: 'Referencias', ribReview: 'Revisar',
  ribView: 'Vista', ribHelp: 'Ayuda', ribShare: 'Compartir', ribPageLayout: 'Diseño de página', ribFormulas: 'Fórmulas', ribData: 'Datos',
  ribDraw: 'Dibujar', ribDesign: 'Diseño', ribTransitions: 'Transiciones', ribAnimations: 'Animaciones', ribSlideShow: 'Presentación con diapositivas',
  draftNote: 'Borrador para revisión. Cada cifra y cada afirmación están vinculadas a su fuente.',
  summary: 'Resumen', detail: 'Detalle', sources: 'Fuentes', overview: 'Visión general', slideOf: '{n} de {count}',
  withCowork: 'CON COPILOT COWORK', goalRevenue: 'Aumentar ingresos', goalCosts: 'Reducir costes', goalRisks: 'Gestionar riesgos',
};

// French in France sets a no-break space before ? and :.
const frFR: Table = {
  today: 'AUJOURD’HUI', deadlineMissed: 'Échéance manquée', draftV7: 'Brouillon v7', rework: 'À REFAIRE',
  colItem: 'Élément', colSource: 'Source', colCheck: 'Contrôle', colStatus: 'Statut',
  markCheck: 'À vérifier', markMismatch: 'Écart', markMissing: 'Manquant',
  inbox: 'Boîte de réception', overdue: 'En retard', thisMonth: 'Ce mois-ci', deadline: 'Échéance',
  dayMon: 'L', dayTue: 'M', dayWed: 'M', dayThu: 'J', dayFri: 'V', daySat: 'S', daySun: 'D', fullStop: '.',
  navHome: 'Accueil', navCode: 'Code', navNew: 'Nouveau', navSearch: 'Rechercher', navLibrary: 'Bibliothèque',
  navAutomations: 'Automatisations', navPlugins: 'Plug-ins', navAgents: 'Agents', navWorkspaces: 'Espaces de travail',
  pinned: 'Épinglés', projects: 'Projets', work: 'Travail',
  greeting: 'Bonjour, comment puis-je vous aider\u00a0?', startTask: 'Démarrer une tâche', chat: 'Conversation', auto: 'Automatique',
  tryNext: 'À essayer ensuite', showMore: 'Afficher plus',
  tryStatus: 'Planifier mon rapport hebdomadaire', tryReplies: 'Rédiger des réponses Teams et e-mail', tryDeck: 'Créer une présentation PowerPoint',
  reading: 'Lecture en cours',
  wordDocument: 'Document Word', excelWorkbook: 'Classeur Excel', pptPresentation: 'Présentation',
  htmlPage: 'Page HTML', emailDraft: 'Brouillon d’e-mail', data: 'Données',
  readyToSend: 'Prêt à envoyer pour relecture', to: 'À\u00a0:', subject: 'Objet\u00a0:', send: 'Envoyer', edit: 'Modifier', sentTo: 'Envoyé à\u00a0: {decider}',
  messageCowork: 'Envoyer un message à Cowork', aiNote: 'Le contenu généré par l’IA peut être incorrect',
  workspace: 'Espace de travail', steps: 'Étapes', output: 'Résultats', updatedJustNow: 'Mis à jour à l’instant',
  openInWord: 'Ouvrir dans Word', openInExcel: 'Ouvrir dans Excel', openInPowerPoint: 'Ouvrir dans PowerPoint', share: 'Partager',
  ribFile: 'Fichier', ribHome: 'Accueil', ribInsert: 'Insertion', ribLayout: 'Mise en page', ribReferences: 'Références', ribReview: 'Révision',
  ribView: 'Affichage', ribHelp: 'Aide', ribShare: 'Partager', ribPageLayout: 'Mise en page', ribFormulas: 'Formules', ribData: 'Données',
  ribDraw: 'Dessin', ribDesign: 'Création', ribTransitions: 'Transitions', ribAnimations: 'Animations', ribSlideShow: 'Diaporama',
  draftNote: 'Brouillon pour relecture. Chaque chiffre et chaque affirmation sont liés à leur source.',
  summary: 'Synthèse', detail: 'Détail', sources: 'Sources', overview: 'Vue d’ensemble', slideOf: '{n} sur {count}',
  withCowork: 'AVEC COPILOT COWORK', goalRevenue: 'Augmenter les revenus', goalCosts: 'Réduire les coûts', goalRisks: 'Gérer les risques',
};

// Canadian French: no space before ?, courriel and clavardage, and the Studio's own word for the revenue goal.
const frCA: Table = {
  ...frFR,
  greeting: 'Bonjour, comment puis-je vous aider?', chat: 'Clavardage',
  emailDraft: 'Brouillon de courriel', tryReplies: 'Rédiger des réponses Teams et courriel', goalRevenue: 'Hausser les revenus',
};

const itIT: Table = {
  today: 'OGGI', deadlineMissed: 'Scadenza mancata', draftV7: 'Bozza v7', rework: 'DA RIFARE',
  colItem: 'Voce', colSource: 'Fonte', colCheck: 'Controllo', colStatus: 'Stato',
  markCheck: 'Verificare', markMismatch: 'Discordanza', markMissing: 'Mancante',
  inbox: 'Posta in arrivo', overdue: 'Scaduto', thisMonth: 'Questo mese', deadline: 'Scadenza',
  dayMon: 'L', dayTue: 'M', dayWed: 'M', dayThu: 'G', dayFri: 'V', daySat: 'S', daySun: 'D', fullStop: '.',
  navHome: 'Home', navCode: 'Codice', navNew: 'Nuovo', navSearch: 'Cerca', navLibrary: 'Raccolta',
  navAutomations: 'Automazioni', navPlugins: 'Plug-in', navAgents: 'Agenti', navWorkspaces: 'Aree di lavoro',
  pinned: 'Aggiunti', projects: 'Progetti', work: 'Lavoro',
  greeting: 'Salve, in cosa posso essere utile?', startTask: 'Avvia un’attività', chat: 'Chat', auto: 'Automatico',
  tryNext: 'Altre idee da provare', showMore: 'Mostra altro',
  tryStatus: 'Pianificare il report di stato settimanale', tryReplies: 'Bozze di risposta per Teams ed e\u2011mail', tryDeck: 'Creare un pitch deck in PowerPoint',
  reading: 'Lettura in corso',
  wordDocument: 'Documento di Word', excelWorkbook: 'Cartella di lavoro', pptPresentation: 'Presentazione',
  htmlPage: 'Pagina HTML', emailDraft: 'Bozza di e-mail', data: 'Dati',
  readyToSend: 'Pronto per l’invio in revisione', to: 'A:', subject: 'Oggetto:', send: 'Invia', edit: 'Modifica', sentTo: 'Inviato a: {decider}',
  messageCowork: 'Invia un messaggio a Cowork', aiNote: 'I contenuti generati dall’IA potrebbero non essere corretti',
  workspace: 'Area di lavoro', steps: 'Passaggi', output: 'Risultati', updatedJustNow: 'Aggiornato ora',
  openInWord: 'Apri in Word', openInExcel: 'Apri in Excel', openInPowerPoint: 'Apri in PowerPoint', share: 'Condividi',
  ribFile: 'File', ribHome: 'Home', ribInsert: 'Inserisci', ribLayout: 'Layout', ribReferences: 'Riferimenti', ribReview: 'Revisione',
  ribView: 'Visualizza', ribHelp: 'Guida', ribShare: 'Condividi', ribPageLayout: 'Layout di pagina', ribFormulas: 'Formule', ribData: 'Dati',
  ribDraw: 'Disegno', ribDesign: 'Progettazione', ribTransitions: 'Transizioni', ribAnimations: 'Animazioni', ribSlideShow: 'Presentazione',
  draftNote: 'Bozza per la revisione. Ogni dato e ogni affermazione sono collegati alla fonte.',
  summary: 'Riepilogo', detail: 'Dettaglio', sources: 'Fonti', overview: 'Panoramica', slideOf: '{n} di {count}',
  withCowork: 'CON COPILOT COWORK', goalRevenue: 'Aumentare i ricavi', goalCosts: 'Ridurre i costi', goalRisks: 'Gestire i rischi',
};

// Japanese, Chinese: the pain line ends on the ideographic full stop.
const jaJP: Table = {
  today: '現在', deadlineMissed: '期限超過', draftV7: '下書き v7', rework: '差し戻し',
  colItem: '項目', colSource: '出典', colCheck: '確認', colStatus: '状態',
  markCheck: '要確認', markMismatch: '不一致', markMissing: '欠落',
  inbox: '受信トレイ', overdue: '期限切れ', thisMonth: '今月', deadline: '期限',
  dayMon: '月', dayTue: '火', dayWed: '水', dayThu: '木', dayFri: '金', daySat: '土', daySun: '日', fullStop: '。',
  navHome: 'ホーム', navCode: 'コード', navNew: '新規', navSearch: '検索', navLibrary: 'ライブラリ',
  navAutomations: '自動化', navPlugins: 'プラグイン', navAgents: 'エージェント', navWorkspaces: 'ワークスペース',
  pinned: 'ピン留め', projects: 'プロジェクト', work: '職場',
  greeting: 'こんにちは、何をお手伝いしましょうか？', startTask: 'タスクを開始', chat: 'チャット', auto: '自動',
  tryNext: '次はこちらをお試しください', showMore: 'さらに表示',
  tryStatus: '週次の状況報告をスケジュール', tryReplies: 'Teams とメールの返信を下書き', tryDeck: 'PowerPoint で提案資料を作成',
  reading: '読み取り中',
  wordDocument: 'Word 文書', excelWorkbook: 'Excel ブック', pptPresentation: 'プレゼンテーション',
  htmlPage: 'HTML ページ', emailDraft: 'メールの下書き', data: 'データ',
  readyToSend: 'レビュー依頼の準備ができました', to: '宛先:', subject: '件名:', send: '送信', edit: '編集', sentTo: '{decider}に送信しました',
  messageCowork: 'Cowork にメッセージを送信', aiNote: 'AI で生成されたコンテンツは誤りを含む可能性があります',
  workspace: 'ワークスペース', steps: 'ステップ', output: '成果物', updatedJustNow: 'たった今更新',
  openInWord: 'Word で開く', openInExcel: 'Excel で開く', openInPowerPoint: 'PowerPoint で開く', share: '共有',
  ribFile: 'ファイル', ribHome: 'ホーム', ribInsert: '挿入', ribLayout: 'レイアウト', ribReferences: '参考資料', ribReview: '校閲',
  ribView: '表示', ribHelp: 'ヘルプ', ribShare: '共有', ribPageLayout: 'ページ レイアウト', ribFormulas: '数式', ribData: 'データ',
  ribDraw: '描画', ribDesign: 'デザイン', ribTransitions: '画面切り替え', ribAnimations: 'アニメーション', ribSlideShow: 'スライド ショー',
  draftNote: 'レビュー用の下書きです。すべての数値と記述が出典にリンクされています。',
  summary: '概要', detail: '詳細', sources: '出典', overview: '全体像', slideOf: '{n} / {count}',
  withCowork: 'COPILOT COWORK 導入後', goalRevenue: '売上拡大', goalCosts: 'コスト削減', goalRisks: 'リスク管理',
};

const koKR: Table = {
  today: '현재', deadlineMissed: '마감 기한 초과', draftV7: '초안 v7', rework: '재작업',
  colItem: '항목', colSource: '출처', colCheck: '확인', colStatus: '상태',
  markCheck: '확인 필요', markMismatch: '불일치', markMissing: '누락',
  inbox: '받은 편지함', overdue: '기한 지남', thisMonth: '이번 달', deadline: '마감일',
  dayMon: '월', dayTue: '화', dayWed: '수', dayThu: '목', dayFri: '금', daySat: '토', daySun: '일', fullStop: '.',
  navHome: '홈', navCode: '코드', navNew: '새로 만들기', navSearch: '검색', navLibrary: '라이브러리',
  navAutomations: '자동화', navPlugins: '플러그 인', navAgents: '에이전트', navWorkspaces: '작업 영역',
  pinned: '고정됨', projects: '프로젝트', work: '회사',
  greeting: '안녕하세요, 무엇을 도와드릴까요?', startTask: '작업 시작', chat: '채팅', auto: '자동',
  tryNext: '이런 작업도 해 보세요', showMore: '더 보기',
  tryStatus: '주간 상태 보고서 일정 예약', tryReplies: 'Teams 및 메일 회신 초안 작성', tryDeck: 'PowerPoint로 피치 덱 만들기',
  reading: '읽는 중',
  wordDocument: 'Word 문서', excelWorkbook: 'Excel 통합 문서', pptPresentation: '프레젠테이션',
  htmlPage: 'HTML 페이지', emailDraft: '메일 초안', data: '데이터',
  readyToSend: '검토 요청 준비 완료', to: '받는 사람:', subject: '제목:', send: '보내기', edit: '편집', sentTo: '{decider}에게 보냈습니다',
  messageCowork: 'Cowork에 메시지 보내기', aiNote: 'AI 생성 콘텐츠는 정확하지 않을 수 있습니다',
  workspace: '작업 영역', steps: '단계', output: '결과물', updatedJustNow: '방금 업데이트됨',
  openInWord: 'Word에서 열기', openInExcel: 'Excel에서 열기', openInPowerPoint: 'PowerPoint에서 열기', share: '공유',
  ribFile: '파일', ribHome: '홈', ribInsert: '삽입', ribLayout: '레이아웃', ribReferences: '참조', ribReview: '검토',
  ribView: '보기', ribHelp: '도움말', ribShare: '공유', ribPageLayout: '페이지 레이아웃', ribFormulas: '수식', ribData: '데이터',
  ribDraw: '그리기', ribDesign: '디자인', ribTransitions: '전환', ribAnimations: '애니메이션', ribSlideShow: '슬라이드 쇼',
  draftNote: '검토용 초안입니다. 모든 수치와 내용이 출처에 연결되어 있습니다.',
  summary: '요약', detail: '세부 정보', sources: '출처', overview: '개요', slideOf: '{n} / {count}',
  withCowork: 'COPILOT COWORK 도입 후', goalRevenue: '매출 증대', goalCosts: '비용 절감', goalRisks: '위험 관리',
};

const zhCN: Table = {
  today: '当前', deadlineMissed: '错过截止日期', draftV7: '草稿 v7', rework: '返工',
  colItem: '项目', colSource: '来源', colCheck: '核对', colStatus: '状态',
  markCheck: '待核对', markMismatch: '不一致', markMissing: '缺失',
  inbox: '收件箱', overdue: '已逾期', thisMonth: '本月', deadline: '截止日期',
  dayMon: '一', dayTue: '二', dayWed: '三', dayThu: '四', dayFri: '五', daySat: '六', daySun: '日', fullStop: '。',
  navHome: '主页', navCode: '代码', navNew: '新建', navSearch: '搜索', navLibrary: '库',
  navAutomations: '自动化', navPlugins: '插件', navAgents: '代理', navWorkspaces: '工作区',
  pinned: '已固定', projects: '项目', work: '工作',
  greeting: '您好，有什么可以帮您？', startTask: '开始任务', chat: '聊天', auto: '自动',
  tryNext: '接下来试试这些', showMore: '显示更多',
  tryStatus: '安排每周状态报告', tryReplies: '起草 Teams 和电子邮件回复', tryDeck: '用 PowerPoint 制作推介演示文稿',
  reading: '正在读取',
  wordDocument: 'Word 文档', excelWorkbook: 'Excel 工作簿', pptPresentation: 'PowerPoint 演示文稿',
  htmlPage: 'HTML 页面', emailDraft: '电子邮件草稿', data: '数据',
  readyToSend: '审阅请求已准备就绪', to: '收件人：', subject: '主题：', send: '发送', edit: '编辑', sentTo: '已发送给{decider}',
  messageCowork: '向 Cowork 发送消息', aiNote: 'AI 生成的内容可能不正确',
  workspace: '工作区', steps: '步骤', output: '成果', updatedJustNow: '刚刚更新',
  openInWord: '在 Word 中打开', openInExcel: '在 Excel 中打开', openInPowerPoint: '在 PowerPoint 中打开', share: '共享',
  ribFile: '文件', ribHome: '开始', ribInsert: '插入', ribLayout: '布局', ribReferences: '引用', ribReview: '审阅',
  ribView: '视图', ribHelp: '帮助', ribShare: '共享', ribPageLayout: '页面布局', ribFormulas: '公式', ribData: '数据',
  ribDraw: '绘图', ribDesign: '设计', ribTransitions: '切换', ribAnimations: '动画', ribSlideShow: '幻灯片放映',
  draftNote: '供审阅的草稿。每个数字和每项陈述都链接到其来源。',
  summary: '摘要', detail: '明细', sources: '来源', overview: '概览', slideOf: '{n} / {count}',
  withCowork: '借助 COPILOT COWORK', goalRevenue: '增加收入', goalCosts: '降低成本', goalRisks: '管理风险',
};

// Dutch addresses the person as "je", as Microsoft 365 does in Dutch.
const nlNL: Table = {
  today: 'VANDAAG', deadlineMissed: 'Deadline gemist', draftV7: 'Concept v7', rework: 'OPNIEUW',
  colItem: 'Post', colSource: 'Bron', colCheck: 'Controle', colStatus: 'Status',
  markCheck: 'Controleren', markMismatch: 'Afwijking', markMissing: 'Ontbreekt',
  inbox: 'Postvak IN', overdue: 'Te laat', thisMonth: 'Deze maand', deadline: 'Deadline',
  dayMon: 'M', dayTue: 'D', dayWed: 'W', dayThu: 'D', dayFri: 'V', daySat: 'Z', daySun: 'Z', fullStop: '.',
  navHome: 'Start', navCode: 'Code', navNew: 'Nieuw', navSearch: 'Zoeken', navLibrary: 'Bibliotheek',
  navAutomations: 'Automatiseringen', navPlugins: 'Plug-ins', navAgents: 'Agents', navWorkspaces: 'Werkruimten',
  pinned: 'Vastgemaakt', projects: 'Projecten', work: 'Werk',
  greeting: 'Hallo, waarmee kan ik je helpen?', startTask: 'Een taak starten', chat: 'Chat', auto: 'Automatisch',
  tryNext: 'Probeer ook eens', showMore: 'Meer weergeven',
  tryStatus: 'Mijn wekelijkse statusrapport plannen', tryReplies: 'Antwoorden voor Teams en e\u2011mail opstellen', tryDeck: 'Een pitchdeck maken in PowerPoint',
  reading: 'Bezig met lezen',
  wordDocument: 'Word-document', excelWorkbook: 'Excel-werkmap', pptPresentation: 'Presentatie',
  htmlPage: 'HTML-pagina', emailDraft: 'E-mailconcept', data: 'Gegevens',
  readyToSend: 'Klaar om ter beoordeling te versturen', to: 'Aan:', subject: 'Onderwerp:', send: 'Verzenden', edit: 'Bewerken', sentTo: 'Verzonden naar: {decider}',
  messageCowork: 'Bericht aan Cowork', aiNote: 'Door AI gegenereerde inhoud kan onjuist zijn',
  workspace: 'Werkruimte', steps: 'Stappen', output: 'Resultaten', updatedJustNow: 'Zojuist bijgewerkt',
  openInWord: 'Openen in Word', openInExcel: 'Openen in Excel', openInPowerPoint: 'Openen in PowerPoint', share: 'Delen',
  ribFile: 'Bestand', ribHome: 'Start', ribInsert: 'Invoegen', ribLayout: 'Indeling', ribReferences: 'Verwijzingen', ribReview: 'Controleren',
  ribView: 'Beeld', ribHelp: 'Help', ribShare: 'Delen', ribPageLayout: 'Pagina-indeling', ribFormulas: 'Formules', ribData: 'Gegevens',
  ribDraw: 'Tekenen', ribDesign: 'Ontwerpen', ribTransitions: 'Overgangen', ribAnimations: 'Animaties', ribSlideShow: 'Diavoorstelling',
  draftNote: 'Concept ter beoordeling. Elk cijfer en elke bewering is gekoppeld aan de bron.',
  summary: 'Samenvatting', detail: 'Details', sources: 'Bronnen', overview: 'Overzicht', slideOf: '{n} van {count}',
  withCowork: 'MET COPILOT COWORK', goalRevenue: 'Omzet verhogen', goalCosts: 'Kosten verlagen', goalRisks: 'Risico’s beheersen',
};

// Hebrew and Arabic: gender-neutral (verbal nouns on buttons, no "you"), the days as their calendars mark them, product names in Latin
// letters. They read right to left (page.ts sets the film's text that way).
const heIL: Table = {
  today: 'היום', deadlineMissed: 'המועד חלף', draftV7: 'טיוטה v7', rework: 'לתיקון',
  colItem: 'פריט', colSource: 'מקור', colCheck: 'בדיקה', colStatus: 'סטטוס',
  markCheck: 'לבדיקה', markMismatch: 'אי התאמה', markMissing: 'חסר',
  inbox: 'תיבת דואר נכנס', overdue: 'באיחור', thisMonth: 'החודש', deadline: 'מועד אחרון',
  dayMon: 'ב׳', dayTue: 'ג׳', dayWed: 'ד׳', dayThu: 'ה׳', dayFri: 'ו׳', daySat: 'ש׳', daySun: 'א׳', fullStop: '.',
  navHome: 'בית', navCode: 'קוד', navNew: 'חדש', navSearch: 'חיפוש', navLibrary: 'ספרייה',
  navAutomations: 'אוטומציות', navPlugins: 'תוספים', navAgents: 'סוכנים', navWorkspaces: 'סביבות עבודה',
  pinned: 'מוצמדים', projects: 'פרויקטים', work: 'עבודה',
  greeting: 'שלום, במה אפשר לעזור?', startTask: 'התחלת משימה', chat: 'צ׳אט', auto: 'אוטומטי',
  tryNext: 'כדאי לנסות גם', showMore: 'הצגת עוד',
  tryStatus: 'תזמון דוח הסטטוס השבועי שלי', tryReplies: 'ניסוח תשובות ל\u2011Teams ולדוא״ל', tryDeck: 'יצירת מצגת מכירה ב\u2011PowerPoint',
  reading: 'קריאה',
  wordDocument: 'מסמך Word', excelWorkbook: 'חוברת Excel', pptPresentation: 'מצגת PowerPoint',
  htmlPage: 'דף HTML', emailDraft: 'טיוטת דוא״ל', data: 'נתונים',
  readyToSend: 'מוכן לשליחה לבדיקה', to: 'אל:', subject: 'נושא:', send: 'שליחה', edit: 'עריכה', sentTo: 'נשלח אל: {decider}',
  messageCowork: 'הודעה ל\u2011Cowork', aiNote: 'תוכן שנוצר על ידי בינה מלאכותית עשוי להיות שגוי',
  workspace: 'סביבת עבודה', steps: 'שלבים', output: 'תוצרים', updatedJustNow: 'עודכן זה עתה',
  openInWord: 'פתיחה ב\u2011Word', openInExcel: 'פתיחה ב\u2011Excel', openInPowerPoint: 'פתיחה ב\u2011PowerPoint', share: 'שיתוף',
  ribFile: 'קובץ', ribHome: 'בית', ribInsert: 'הוספה', ribLayout: 'פריסה', ribReferences: 'הפניות', ribReview: 'סקירה',
  ribView: 'תצוגה', ribHelp: 'עזרה', ribShare: 'שיתוף', ribPageLayout: 'פריסת עמוד', ribFormulas: 'נוסחאות', ribData: 'נתונים',
  ribDraw: 'ציור', ribDesign: 'עיצוב', ribTransitions: 'מעברים', ribAnimations: 'הנפשות', ribSlideShow: 'הצגת שקופיות',
  draftNote: 'טיוטה לבדיקה. כל נתון וכל קביעה מקושרים למקור שלהם.',
  summary: 'סיכום', detail: 'פירוט', sources: 'מקורות', overview: 'סקירה כללית', slideOf: '{n} מתוך {count}',
  withCowork: 'עם COPILOT COWORK', goalRevenue: 'הגדלת הכנסות', goalCosts: 'הפחתת עלויות', goalRisks: 'ניהול סיכונים',
};

// Modern Standard Arabic, with Western digits.
const arAE: Table = {
  today: 'اليوم', deadlineMissed: 'فات الموعد النهائي', draftV7: 'مسودة v7', rework: 'للتعديل',
  colItem: 'البند', colSource: 'المصدر', colCheck: 'التحقق', colStatus: 'الحالة',
  markCheck: 'للتحقق', markMismatch: 'عدم تطابق', markMissing: 'مفقود',
  inbox: 'علبة الوارد', overdue: 'متأخر', thisMonth: 'هذا الشهر', deadline: 'الموعد النهائي',
  dayMon: 'ن', dayTue: 'ث', dayWed: 'ر', dayThu: 'خ', dayFri: 'ج', daySat: 'س', daySun: 'ح', fullStop: '.',
  navHome: 'الرئيسية', navCode: 'التعليمات البرمجية', navNew: 'جديد', navSearch: 'بحث', navLibrary: 'المكتبة',
  navAutomations: 'التشغيل التلقائي', navPlugins: 'المكوّنات الإضافية', navAgents: 'الوكلاء', navWorkspaces: 'مساحات العمل',
  pinned: 'المثبّتة', projects: 'المشاريع', work: 'العمل',
  greeting: 'مرحباً، كيف يمكنني المساعدة؟', startTask: 'بدء مهمة', chat: 'الدردشة', auto: 'تلقائي',
  tryNext: 'أفكار أخرى للتجربة', showMore: 'عرض المزيد',
  tryStatus: 'جدولة تقرير الحالة الأسبوعي', tryReplies: 'صياغة ردود لـ Teams والبريد الإلكتروني', tryDeck: 'إنشاء عرض تقديمي في PowerPoint',
  reading: 'جارٍ القراءة',
  wordDocument: 'مستند Word', excelWorkbook: 'مصنف Excel', pptPresentation: 'عرض تقديمي',
  htmlPage: 'صفحة HTML', emailDraft: 'مسودة بريد إلكتروني', data: 'بيانات',
  readyToSend: 'جاهز للإرسال للمراجعة', to: 'إلى:', subject: 'الموضوع:', send: 'إرسال', edit: 'تحرير', sentTo: 'تم الإرسال إلى: {decider}',
  messageCowork: 'رسالة إلى Cowork', aiNote: 'قد يكون المحتوى الذي تم إنشاؤه بواسطة الذكاء الاصطناعي غير صحيح',
  workspace: 'مساحة العمل', steps: 'الخطوات', output: 'النتائج', updatedJustNow: 'تم التحديث للتو',
  openInWord: 'فتح في Word', openInExcel: 'فتح في Excel', openInPowerPoint: 'فتح في PowerPoint', share: 'مشاركة',
  ribFile: 'ملف', ribHome: 'الصفحة الرئيسية', ribInsert: 'إدراج', ribLayout: 'تخطيط', ribReferences: 'مراجع', ribReview: 'مراجعة',
  ribView: 'عرض', ribHelp: 'تعليمات', ribShare: 'مشاركة', ribPageLayout: 'تخطيط الصفحة', ribFormulas: 'صيغ', ribData: 'بيانات',
  ribDraw: 'رسم', ribDesign: 'تصميم', ribTransitions: 'انتقالات', ribAnimations: 'حركات', ribSlideShow: 'عرض الشرائح',
  draftNote: 'مسودة للمراجعة. كل رقم وكل عبارة مرتبطان بمصدرهما.',
  summary: 'الملخص', detail: 'التفاصيل', sources: 'المصادر', overview: 'نظرة عامة', slideOf: '{n} من {count}',
  withCowork: 'مع COPILOT COWORK', goalRevenue: 'زيادة الإيرادات', goalCosts: 'خفض التكاليف', goalRisks: 'إدارة المخاطر',
};

const TABLES: Record<FilmLocale, Table> = {
  'de-DE': deDE, 'es-ES': esES, 'fr-CA': frCA, 'fr-FR': frFR, 'it-IT': itIT, 'nl-NL': nlNL, 'ja-JP': jaJP, 'ko-KR': koKR, 'zh-CN': zhCN,
  'he-IL': heIL, 'ar-AE': arAE,
};

/** The engine's words in each language that is not English, by id. */
export const FILM_UI: Record<FilmLocale, Record<string, string>> = TABLES;

/** One exact replacement in the engine's source: the text to find, how often it must occur, and what replaces each occurrence. */
export type FilmReplacement = { find: string; count: number; replace: string };

const js = (s: string) => s.replace(/[\\']/g, '\\$&').replace(/\r/g, '\\r').replace(/\n/g, '\\n').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
const html = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const tpl = (s: string) => s.replace(/[\\`]/g, '\\$&').replace(/\$\{/g, '\\${');
/** Words the engine escapes itself, as a single-quoted string. */
const str = (s: string) => `'${js(s)}'`;
/** Words the engine puts into its HTML as they are, as a single-quoted string. */
const shown = (s: string) => `'${js(html(s))}'`;
/** Words inside one of the engine's HTML template literals. */
const markup = (s: string) => tpl(html(s));
const array = (form: (s: string) => string, t: Table, ...ids: FilmUiId[]) => `[${ids.map((id) => form(t[id])).join(', ')}]`;
/** The end of the pain line: the engine's own full stop, or either stop where the language has its own. */
const stopAtEnd = (stop: string) => (stop === '.' ? '/\\.$/' : `/(?:\\.|${stop.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&')})$/`);

/** Words with {name} placeholders as engine HTML: the words escaped, each placeholder as the given code. */
function fill(text: string, parts: Record<string, string>): string {
  const used = new Set<string>();
  const out = text.split(/(\{\w+\})/).map((piece, i) => {
    if (i % 2 === 0) return markup(piece);
    const name = piece.slice(1, -1);
    if (!Object.hasOwn(parts, name)) throw new Error(`The movie words ${JSON.stringify(text)} have an unknown placeholder ${piece}.`);
    used.add(name);
    return parts[name];
  }).join('');
  for (const name of Object.keys(parts)) if (!used.has(name)) throw new Error(`The movie words ${JSON.stringify(text)} have no {${name}}.`);
  return out;
}

/**
 * Each replacement as the engine source it writes from a table of words: from the English table, the text to find; from a language's,
 * its replacement. The source around the words is the context that makes each one unique.
 */
const ENTRIES: [count: number, write: (t: Table) => string][] = [
  // The app tiles: the type under each output card, and the pane's open button (both put into the HTML as they are).
  [1, (t) => `label: ${shown(t.wordDocument)}, open: ${shown(t.openInWord)}`],
  [1, (t) => `label: ${shown(t.excelWorkbook)}, open: ${shown(t.openInExcel)}`],
  [1, (t) => `label: ${shown(t.pptPresentation)}, open: ${shown(t.openInPowerPoint)}`],
  [1, (t) => `label: ${shown(t.htmlPage)}, open: ${shown(t.share)}`],
  [1, (t) => `label: ${shown(t.emailDraft)}`],
  [1, (t) => `label: ${shown(t.data)}`],
  [1, (t) => `label: ${shown(t.chat)}`],
  // Act 1: the motifs' defaults, the TODAY chip and the pain line's red full stop.
  [1, (t) => `L.cols || ${array(str, t, 'colItem', 'colSource', 'colCheck', 'colStatus')}`],
  [1, (t) => `'#FFEFD0', ${str(t.markCheck)})`],
  [1, (t) => `L.err || ${str(t.markMismatch)}`],
  [1, (t) => `L.err2 || ${str(t.markMissing)}`],
  [1, (t) => `L.box || ${str(t.inbox)}`],
  [1, (t) => `L.flag || ${str(t.overdue)}`],
  [1, (t) => `L.month || ${str(t.thisMonth)}`],
  [1, (t) => `L.dl || ${str(t.deadline)}`],
  [1, (t) => array(shown, t, 'dayMon', 'dayTue', 'dayWed', 'dayThu', 'dayFri', 'daySat', 'daySun')],
  [1, (t) => `<div class="today"><i></i>${markup(t.today)}</div>`],
  [1, (t) => `late: ${str(t.deadlineMissed)}`],
  [1, (t) => `docsub: ${str(t.draftV7)}`],
  [1, (t) => `stamp: ${str(t.rework)}`],
  [1, (t) => `s.pain.line.replace(${stopAtEnd(t.fullStop)}, '')`],
  [2, (t) => `<i>${markup(t.fullStop)}</i>`],
  // Act 3: the tags over the figures.
  [1, (t) => `el(L, 'ktag', ${shown(t.today)},`],
  [2, (t) => `el(L, 'ktag', ${shown(t.withCowork)},`],
  // Act 2: the Office panes.
  [1, (t) => `const RIB = { word: ${array(shown, t, 'ribFile', 'ribHome', 'ribInsert', 'ribLayout', 'ribReferences', 'ribReview', 'ribView', 'ribHelp')}, `
    + `excel: ${array(shown, t, 'ribFile', 'ribHome', 'ribInsert', 'ribShare', 'ribPageLayout', 'ribFormulas', 'ribData', 'ribReview', 'ribView', 'ribHelp')}, `
    + `ppt: ${array(shown, t, 'ribFile', 'ribHome', 'ribInsert', 'ribDraw', 'ribDesign', 'ribTransitions', 'ribAnimations', 'ribSlideShow', 'ribReview', 'ribView')} };`],
  [1, (t) => `o.meta || ${str(t.draftNote)}`],
  [1, (t) => `<div class="dh">${markup(t.summary)}</div>`],
  [1, (t) => `o.tabs || ${array(str, t, 'summary', 'detail', 'sources')}`],
  [1, (t) => fill(t.slideOf, { n: '<b>1</b>', count: '${o.count || 12}' })],
  [1, (t) => fill(t.slideOf, { n: '<b>2</b>', count: '${o.count || 12}' })],
  [1, (t) => `o.sections[0] || ${str(t.overview)}`],
  [1, (t) => `\${ico('share', 17)}${markup(t.share)}</span>`],
  [1, (t) => `[${shown(t.tryStatus)},`],
  [1, (t) => `[${shown(t.tryReplies)},`],
  [1, (t) => `[${shown(t.tryDeck)},`],
  // Act 2: the task.
  [1, (t) => `<div class="readlab">${markup(t.reading)}</div>`],
  [1, (t) => `s.send.title || ${str(t.readyToSend)}`],
  [1, (t) => `<b>${markup(t.to)}</b>`],
  [1, (t) => `<b>${markup(t.subject)}</b>`],
  [1, (t) => `<span class="btn dark bsend">${markup(t.send)}</span>`],
  [1, (t) => `<span class="btn line bedit">${markup(t.edit)}</span>`],
  [1, (t) => `<div class="composer">${markup(t.messageCowork)}<`],
  [1, (t) => `<span class="sp"></span>${markup(t.auto)} \${ico('chev', 13)}`],
  [1, (t) => `<div class="ainote">${markup(t.aiNote)}</div>`],
  [1, (t) => `<span>${markup(t.workspace)} \${ico('chev', 14)}</span>`],
  [1, (t) => `<div class="wsl">${markup(t.steps)}<span>`],
  [1, (t) => `<div class="wsl" style="margin-top:20px">${markup(t.output)}<span>`],
  [1, (t) => `<div class="up">${markup(t.updatedJustNow)}</div>`],
  // Act 2: the home screen.
  [1, (t) => `<span class="on">${markup(t.navHome)}</span><span>${markup(t.navCode)}</span>`],
  [1, (t) => `[['pluscircle', ${shown(t.navNew)}, 1], ['search', ${shown(t.navSearch)}], ['library', ${shown(t.navLibrary)}], `
    + `['loop', ${shown(t.navAutomations)}], ['blocks', ${shown(t.navPlugins)}], ['agent', ${shown(t.navAgents)}], ['layers', ${shown(t.navWorkspaces)}]]`],
  [1, (t) => `<div class="navlab">${markup(t.pinned)}</div>`],
  [1, (t) => `<div class="navlab">${markup(t.projects)}</div>`],
  [1, (t) => `<span class="wtag">${markup(t.work)}</span>`],
  [1, (t) => `<div class="greet">${markup(t.greeting)}</div>`],
  [1, (t) => `<span class="ph">${markup(t.startTask)}</span>`],
  [1, (t) => `<span class="tog"><span>${markup(t.chat)}</span>`],
  [1, (t) => `<span class="auto">${markup(t.auto)} \${ico('chev', 14)}</span>`],
  [1, (t) => `<b>${markup(t.tryNext)}</b><span>${markup(t.showMore)}</span>`],
];

const isFilmLocale = (locale: string): locale is FilmLocale => Object.hasOwn(TABLES, locale);

type ReviewLabels = Pick<Table, 'readyToSend' | 'send' | 'sentTo'>;

/** Workshop films show a draft for a person, not a completed send. Other consumers keep the original labels. */
export function filmReplacements(locale: Locale, review?: ReviewLabels): FilmReplacement[] {
  const t = { ...(isFilmLocale(locale) ? TABLES[locale] : FILM_UI_EN), ...review };
  const goals = (['goalRevenue', 'goalCosts', 'goalRisks'] as const).map((id) => `[${str(FILM_UI_EN[id].toLowerCase())}, ${str(t[id])}]`).join(', ');
  return [
    ...ENTRIES.map(([count, write]) => ({ find: write(FILM_UI_EN), count, replace: write(t) })),
    // The goal pill: the spec keeps its English goal value, shown in the viewer's language.
    { find: "esc((SPEC.goal || '').toUpperCase())", count: 1, replace: `esc((new Map([${goals}]).get(String(SPEC.goal || '').toLowerCase()) || SPEC.goal || '').toUpperCase())` },
    // English lower-cases the decider after "the"; each language has a sentence of its own.
    { find: 'Sent to the ${esc(low(s.decider))}', count: 1, replace: fill(t.sentTo, { decider: '${esc(s.decider)}' }) },
  ];
}

function occurrences(source: string, find: string): number[] {
  const at: number[] = [];
  if (find) for (let i = source.indexOf(find); i >= 0; i = source.indexOf(find, i + find.length)) at.push(i);
  return at;
}

/** The film engine's source in a language: as it is in English, with the engine's own words translated in any other. */
export function localiseEngine(source: string, locale: Locale, review?: ReviewLabels): string {
  if (!isFilmLocale(locale) && !review) return source;
  const edits: { at: number; end: number; text: string }[] = [];
  for (const { find, count, replace } of filmReplacements(locale, review)) {
    const found = occurrences(source, find);
    if (found.length !== count) throw new Error(`The movie engine has changed: ${JSON.stringify(find)} occurs ${found.length} times, not ${count}.`);
    for (const at of found) edits.push({ at, end: at + find.length, text: replace });
  }
  // Every replacement is placed in the original source, so that none changes what another finds.
  edits.sort((a, b) => a.at - b.at);
  let out = '';
  let from = 0;
  for (const { at, end, text } of edits) {
    if (at < from) throw new Error(`Two movie replacements overlap at character ${at} of the engine.`);
    out += source.slice(from, at) + text;
    from = end;
  }
  return out + source.slice(from);
}
