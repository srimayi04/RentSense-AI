import RentSenseChat from "@/components/rentsense-chat"

export default function Page() {
  return (
    <main className="min-h-dvh flex flex-col">
      <div className="flex-1 bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 relative overflow-hidden">
        {/* Decorative gradient orbs */}
        <div className="absolute top-20 -right-32 w-96 h-96 bg-gradient-to-br from-blue-600/20 to-teal-600/20 rounded-full blur-3xl opacity-60"></div>
        <div className="absolute bottom-32 -left-32 w-96 h-96 bg-gradient-to-tr from-indigo-600/20 to-blue-600/20 rounded-full blur-3xl opacity-60"></div>

        <div className="relative z-10 max-w-3xl mx-auto px-4 py-16 md:py-24 flex flex-col h-full">
          <header className="mb-12">
            <div className="flex items-baseline gap-2 mb-4">
              <span className="inline-block px-3 py-1 rounded-full bg-gradient-to-r from-blue-500/20 to-teal-500/20 border border-blue-400/30 text-xs font-semibold text-blue-300">
                AI POWERED
              </span>
            </div>
            <h1 className="text-4xl md:text-5xl font-bold text-balance tracking-tight text-white mb-2">RentSense AI</h1>
            <p className="text-lg text-slate-300">Get realistic rent estimates and neighborhood insights instantly.</p>
          </header>

          <div className="flex-1 flex flex-col">
            <RentSenseChat />
          </div>

          <footer className="mt-8 text-xs text-slate-400">
            <p>
              💡 Try:{" "}
              <span className="text-slate-300 font-medium">"Estimated rent for a 2BHK in Koramangala, Bangalore"</span>
            </p>
          </footer>
        </div>
      </div>
    </main>
  )
}
