export default function LoadingScreen() {
  return (
    <div className="fixed inset-0 z-[100] bg-raksha-bg flex flex-col items-center justify-center">
      {/* Radar Animation */}
      <div className="relative w-32 h-32 mb-8">
        {/* Outer ring */}
        <div className="absolute inset-0 rounded-full border-2 border-raksha-blue/20" />
        <div className="absolute inset-3 rounded-full border border-raksha-blue/15" />
        <div className="absolute inset-6 rounded-full border border-raksha-blue/10" />

        {/* Sweep */}
        <div className="absolute inset-0 animate-radar origin-center">
          <div className="absolute top-1/2 left-1/2 w-1/2 h-0.5 origin-left"
            style={{
              background: 'linear-gradient(to right, rgba(45, 212, 245, 0.6), transparent)',
            }}
          />
        </div>

        {/* Center dot */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-3 h-3 bg-raksha-blue rounded-full animate-pulse-green" />

        {/* Shield icon */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-3xl">
          🛡️
        </div>
      </div>

      {/* Text */}
      <h2 className="font-rajdhani text-2xl font-bold text-raksha-text tracking-wider mb-2">
        RAKSHA AI
      </h2>
      <p className="text-xs font-mono text-raksha-text-muted tracking-widest uppercase mb-6">
        Initializing ASTRA Engine...
      </p>

      {/* Loading bar */}
      <div className="w-48 h-1 rounded-full bg-raksha-border overflow-hidden">
        <div
          className="h-full rounded-full bg-gradient-to-r from-raksha-blue to-raksha-purple"
          style={{
            animation: 'loadingBar 2s ease-in-out infinite',
          }}
        />
      </div>

      <style>{`
        @keyframes loadingBar {
          0% { width: 0%; margin-left: 0; }
          50% { width: 60%; margin-left: 20%; }
          100% { width: 0%; margin-left: 100%; }
        }
      `}</style>
    </div>
  );
}
