import { Chess, type Move } from 'chess.js'

export const chapters = ['Taşları tanı', 'Şahını koru', 'Usta hamleler'] as const
export interface Lesson {
  id: string
  title: string
  fen: string
  task: string
  hint: string
  why: string
  retry?: string
  // Kabulde özel hamle ya da görev koşulu hesaplanır. Tüm geçerli yolları kabul et.
  goal: 'escape' | 'block' | 'mate' | 'check' | 'fork' | 'enPassant' | 'castle' | 'promote' | 'capture' | 'double'
  piece?: Move['piece']
}

export const lessons: Lesson[] = [
  {
    id: 'piyon', title: 'İlk adım', fen: '4k3/8/8/8/8/8/3P4/4K3 w - - 0 1',
    task: 'Beyaz piyonu tek hamlede iki kare ilerlet.', goal: 'double',
    hint: 'Önce piyona dokun. Önündeki iki kare de boş.',
    why: 'Piyon, başlangıç karesindeyken önü boşsa iki kare ilerleyebilir.',
  }, {
    id: 'kale', title: 'Açık yol', fen: '4k3/8/p7/8/8/8/8/R3K3 w - - 0 1',
    task: 'Kalenle siyah piyonu al.', goal: 'capture', piece: 'r',
    hint: 'Kale düz gider. Piyonla arasında taş var mı?',
    why: 'Kale aynı sütunda ilerledi ve piyonun yerine geçti.',
  }, {
    id: 'fil', title: 'Çapraz yol', fen: '4k3/8/8/6p1/8/8/8/2B1K3 w - - 0 1',
    task: 'Filinle siyah piyonu al.', goal: 'capture', piece: 'b',
    hint: 'Filin durduğu renkteki kareleri çapraz takip et.',
    why: 'Fil, çaprazındaki boş yolu izleyip piyonu aldı.',
  }, {
    id: 'at', title: 'Engeli aş', fen: '4k3/8/8/8/8/5p2/5PPP/4K1N1 w - - 0 1',
    task: 'Atınla siyah piyonu al.', goal: 'capture', piece: 'n',
    hint: 'Önündeki piyonlar atını durduramaz. L biçiminde sıçra.',
    why: 'At iki kare ileri, bir kare yana sıçradı. Aradaki taşların üstünden atlayabilir.',
  }, {
    id: 'vezir', title: 'İki yön', fen: '7k/8/8/1r6/8/3Q4/3P4/4K3 w - - 0 1',
    task: 'Vezirinle siyah kaleyi al.', goal: 'capture', piece: 'q',
    hint: 'Vezir kale gibi düz, fil gibi çapraz gider. İki yolu da düşün.',
    why: 'Vezir bu kez çapraz ilerleyerek kaleyi aldı.',
  }, {
    id: 'capraz', title: 'Piyonun sırrı', fen: '4k3/8/8/8/3p4/4P3/8/4K3 w - - 0 1',
    task: 'Beyaz piyonla siyah piyonu al.', goal: 'capture', piece: 'p',
    hint: 'Piyonun yürüdüğü yönle taş aldığı yön aynı mı?',
    why: 'Piyon düz ilerler ama bir kare ileri çaprazındaki taşı alır.',
  }, {
    id: 'kac', title: 'Kaçış yolu', fen: '4r1k1/8/8/8/8/8/8/4K3 w - - 0 1',
    task: 'Siyah kale şah çekti. Şahını kurtar.', goal: 'escape',
    retry: 'Şahın için güvenli bir kare ara.',
    hint: 'Kalenin baktığı sütundan çık. Şahın bir kare gidebilir.',
    why: 'Şah, kalenin ulaşamadığı güvenli bir kareye geçti.',
  }, {
    id: 'koru', title: 'Savunmaya gel', fen: '4k3/8/8/8/8/3n4/8/3RK3 w - - 0 1',
    task: 'Şahını tehdit eden atı kalenle al.', goal: 'capture', piece: 'r',
    retry: 'Bu görevde şahın yerinde kalsın. Şah çeken atı kalenle nasıl alabilirsin?',
    hint: 'At ile kalen aynı sütunda. Araya bir taş giriyor mu?',
    why: 'Tehdit eden atı alınca şahın güvende kaldı.',
  }, {
    id: 'perde', title: 'Canlı kalkan', fen: '4r1k1/8/8/8/8/8/3B4/4K3 w - - 0 1',
    task: 'Filini araya koyarak şahını koru.', goal: 'block',
    retry: 'Bu görevde şahın yerinde kalsın. Filini araya koyup tehdidi kesmenin bir yolunu ara.',
    hint: 'Filin gidebildiği karelerden hangisi kale ile şahının arasında?',
    why: 'Fil araya girdi. Kale taşların üstünden atlayamaz.',
  }, {
    id: 'cek', title: 'Sıra sende', fen: '6k1/8/8/8/8/8/8/R3K3 w - - 0 1',
    task: 'Kalenle siyah şaha şah çek.', goal: 'check',
    hint: 'Kalen siyah şahın satırına veya sütununa geçebilir mi?',
    why: 'Kalen siyah şahı tehdit ediyor. Rakibin ilk işi şahını kurtarmak.',
  }, {
    id: 'rok', title: 'Şahın sığınağı', fen: '4k3/8/8/8/8/8/5PPP/4K2R w K - 0 1',
    task: 'Kısa rok yap. Şahını kaleye doğru iki kare götür.', goal: 'castle',
    hint: 'Önce şahı seç. Şah ile kale daha önce oynamadı ve araları boş.',
    why: 'Şah iki kare gitti, kale yanına geçti. Şahın ilk karesi, yolu ve varış karesi tehdit altında değildi.',
  }, {
    id: 'terfi', title: 'Yeni bir vezir', fen: '7k/P7/8/8/8/8/8/4K3 w - - 0 1',
    task: 'Piyonunu son sıraya götürüp vezir yap.', goal: 'promote',
    hint: 'Bir adım sonra bir taş seçeceksin. Tacında küçük toplar olana bak.',
    why: 'Son sıraya gelen piyon vezire, kaleye, file veya ata dönüşür. Buna terfi denir.',
  }, {
    id: 'gecerken', title: 'Geçerken al', fen: '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2',
    task: 'Siyah piyon d7’den d5’e yeni geldi. Beyaz piyonla onu geçerken al.', goal: 'enPassant',
    hint: 'Hemen şimdi, sanki siyah piyon bir kare ilerlemiş gibi çapraz git.',
    why: 'İki kare ilerleyip yanına gelen piyonu sadece hemen sonraki hamlede böyle alabilirsin.',
  }, {
    id: 'catal', title: 'At çatalı', fen: '4k3/8/8/3N3q/8/8/8/4K3 w - - 0 1',
    task: 'Atınla aynı anda siyah şahı ve veziri tehdit et.', goal: 'fork',
    hint: 'Atın gidebileceği karelerden hem şaha hem vezire birer L yolu ara.',
    why: 'At iki taşı birden tehdit etti. Buna çatal denir. Siyah önce şahını kurtarmalı.',
  }, {
    id: 'kale-mat', title: 'Son sıra', fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1',
    task: 'Beyaz kaleyle tek hamlede mat yap.', goal: 'mate',
    hint: 'Siyah şahın önünü kendi piyonları kapatıyor. Yanındaki kareleri de tut.',
    why: 'Kale şah çekti. Şah kaçamıyor, kaleyi alamıyor ve araya taş koyamıyor.',
  }, {
    id: 'terfi-at', title: 'Sürpriz terfi', fen: '8/2P1k3/1q6/8/8/8/8/4K3 w - - 0 1',
    task: 'Piyonunu hem siyah şahı hem de veziri tehdit edecek bir taşa dönüştür.', goal: 'fork',
    hint: 'Son sıradan her iki rakip taşa giden yolları düşün. En güçlü taşı seçmek şart mı?',
    why: 'Yeni at, şahı ve veziri birlikte tehdit ediyor. Başka bir taş bu iki kareye birden ulaşamazdı.',
  }, {
    id: 'destek', title: 'Şahın desteği', fen: '7k/8/6K1/8/8/8/8/1Q6 w - - 0 1',
    task: 'Şahının tuttuğu karelerden yararlan. Vezirinle tek hamlede mat yap.', goal: 'mate',
    hint: 'Beyaz şahın tuttuğu kareleri incele. Siyah şahın kaçışını vezirle kapat.',
    why: 'Vezir şah çekerken iki beyaz taş birlikte bütün kaçış karelerini tuttu.',
  }, {
    id: 'final', title: 'Son hamle', fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4',
    task: 'Filinden destek alarak vezirinle tek hamlede mat yap.', goal: 'mate',
    hint: 'Beyaz filin siyah şahın yakınına uzanan çaprazına bak.',
    why: 'Fil vezirini koruyor. Siyah şah veziri alamaz ve gidecek güvenli karesi yok.',
  },
]

export function solves(lesson: Lesson, move: Move) {
  switch (lesson.goal) {
    case 'double': return move.isBigPawn()
    case 'capture': return move.piece === lesson.piece && move.isCapture()
    case 'escape': return move.piece === 'k'
    case 'block': return move.piece === 'b' && !move.captured
    case 'promote': return move.promotion === 'q'
    case 'enPassant': return move.isEnPassant()
    case 'castle': return move.isKingsideCastle()
    case 'check': return move.piece === 'r' && move.san.endsWith('+')
    case 'mate': return move.san.endsWith('#')
    case 'fork': {
      const after = new Chess(move.after)
      return (['k', 'q'] as const).every(type =>
        after.findPiece({ type, color: 'b' }).some(sq => after.attackers(sq, 'w').includes(move.to)))
    }
  }
}
export const solutions = (lesson: Lesson) => new Chess(lesson.fen).moves({ verbose: true }).filter(move => solves(lesson, move))
