export function MangalaStakeRules({ id }: { id: string }) {
  return <div className="mangala-stake-rules" id={id}>
    <p>Maç başlayınca ikiniz de 2 yıldız ayırırsınız.</p>
    <p><strong>Kazanırsan</strong> kendi yıldızlarını geri alır, 2 yıldız daha kazanırsın.</p>
    <p><strong>Kaybedersen veya pes edersen</strong> ayırdığın 2 yıldız arkadaşına geçer.</p>
    <p>Beraberlikte veya 24 saat hamle yapılmazsa herkes kendi yıldızlarını geri alır.</p>
  </div>
}
