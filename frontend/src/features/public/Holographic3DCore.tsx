import React, { useEffect, useRef } from 'react'

interface Holographic3DCoreProps {
  size?: number
  accent?: 'emerald' | 'blue'
  label?: string
}

/**
 * Interactive 3D Geodesic Medical AI Orb with rotating orbital rings and live ECG pulse.
 */
export const Holographic3DCore: React.FC<Holographic3DCoreProps> = ({
  size = 210,
  accent = 'emerald',
  label = 'RAG + XGBoost Core',
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = size * dpr
    canvas.height = size * dpr
    ctx.scale(dpr, dpr)

    let animId = 0
    let t = 0
    let hoverBoost = 0

    // Fibonacci sphere points for 3D geodesic nodes
    const numPts = 42
    const pts: Array<{ x: number; y: number; z: number }> = []
    const golden = Math.PI * (3 - Math.sqrt(5))
    for (let i = 0; i < numPts; i++) {
      const y = 1 - (i / (numPts - 1)) * 2
      const r = Math.sqrt(1 - y * y)
      const theta = golden * i
      pts.push({ x: Math.cos(theta) * r, y, z: Math.sin(theta) * r })
    }

    const onEnter = () => {
      hoverBoost = 0.025
    }
    const onLeave = () => {
      hoverBoost = 0
    }
    canvas.addEventListener('mouseenter', onEnter)
    canvas.addEventListener('mouseleave', onLeave)

    const rgbPrimary = accent === 'emerald' ? '16, 185, 129' : '59, 130, 246'
    const rgbSecondary = accent === 'emerald' ? '56, 189, 248' : '45, 212, 191'

    const render = () => {
      ctx.clearRect(0, 0, size, size)
      t += 0.016 + hoverBoost

      const cx = size / 2
      const cy = size / 2
      const radius = size * 0.34
      const cosY = Math.cos(t)
      const sinY = Math.sin(t)
      const cosX = Math.cos(t * 0.45)
      const sinX = Math.sin(t * 0.45)

      // Outer atmospheric glow
      const grad = ctx.createRadialGradient(cx, cy, radius * 0.15, cx, cy, radius * 1.45)
      grad.addColorStop(0, `rgba(${rgbPrimary}, 0.28)`)
      grad.addColorStop(0.6, `rgba(${rgbSecondary}, 0.08)`)
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)')
      ctx.fillStyle = grad
      ctx.beginPath()
      ctx.arc(cx, cy, radius * 1.45, 0, Math.PI * 2)
      ctx.fill()

      // Rotating 3D orbital rings
      for (let ring = 0; ring < 2; ring++) {
        ctx.save()
        ctx.translate(cx, cy)
        ctx.rotate(ring === 0 ? t * 0.5 : -t * 0.38 + 0.9)
        ctx.scale(1, 0.36 + ring * 0.14)
        ctx.beginPath()
        ctx.arc(0, 0, radius * (1.22 + ring * 0.12), 0, Math.PI * 2)
        ctx.strokeStyle = `rgba(${ring === 0 ? rgbPrimary : rgbSecondary}, 0.35)`
        ctx.lineWidth = 1.2
        ctx.stroke()
        ctx.restore()
      }

      // Project 3D sphere points
      const projected = pts.map((p) => {
        const x1 = p.x * cosY - p.z * sinY
        const z1 = p.x * sinY + p.z * cosY
        const y2 = p.y * cosX - z1 * sinX
        const z2 = p.y * sinX + z1 * cosX
        const fov = 2.6
        const sc = fov / (fov + z2)
        return {
          px: cx + x1 * radius * sc,
          py: cy + y2 * radius * sc,
          z: z2,
          sc,
        }
      })

      // Draw geodesic edges between nearby 3D nodes
      for (let i = 0; i < projected.length; i++) {
        for (let j = i + 1; j < projected.length; j++) {
          const dx = projected[i].px - projected[j].px
          const dy = projected[i].py - projected[j].py
          const dist = Math.hypot(dx, dy)
          if (dist < radius * 0.62) {
            const alpha = (1 - dist / (radius * 0.62)) * 0.36
            ctx.beginPath()
            ctx.moveTo(projected[i].px, projected[i].py)
            ctx.lineTo(projected[j].px, projected[j].py)
            ctx.strokeStyle = `rgba(${rgbSecondary}, ${alpha})`
            ctx.lineWidth = 0.9
            ctx.stroke()
          }
        }
      }

      // Draw sorted 3D nodes (back to front)
      projected
        .slice()
        .sort((a, b) => b.z - a.z)
        .forEach((p) => {
          const depthAlpha = Math.max(0.18, Math.min(0.95, 0.65 - p.z * 0.38))
          ctx.beginPath()
          ctx.arc(p.px, p.py, 2.3 * p.sc, 0, Math.PI * 2)
          ctx.fillStyle = `rgba(${p.z < 0 ? rgbPrimary : rgbSecondary}, ${depthAlpha})`
          ctx.fill()
        })

      // Center ECG pulse line
      ctx.beginPath()
      const ecgW = radius * 1.15
      for (let i = 0; i <= 40; i++) {
        const xNorm = i / 40
        const px = cx - ecgW / 2 + xNorm * ecgW
        const phase = (xNorm * 2.2 - (t * 0.7) % 1 + 1) % 1
        let yOff = 0
        if (phase > 0.38 && phase < 0.44) yOff = -4
        else if (phase >= 0.44 && phase < 0.48) yOff = 13
        else if (phase >= 0.48 && phase < 0.53) yOff = -16
        else if (phase >= 0.53 && phase < 0.58) yOff = 6
        const py = cy + yOff
        if (i === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.strokeStyle = `rgba(255, 255, 255, 0.85)`
      ctx.lineWidth = 1.6
      ctx.stroke()

      animId = requestAnimationFrame(render)
    }

    animId = requestAnimationFrame(render)
    return () => {
      cancelAnimationFrame(animId)
      canvas.removeEventListener('mouseenter', onEnter)
      canvas.removeEventListener('mouseleave', onLeave)
    }
  }, [size, accent])

  return (
    <div className="relative inline-flex flex-col items-center justify-center select-none">
      <canvas
        ref={canvasRef}
        style={{ width: size, height: size }}
        className="cursor-grab active:cursor-grabbing"
      />
      {label && (
        <span className="-mt-2 text-[10px] font-bold uppercase tracking-wider text-emerald-300/90 bg-slate-900/80 border border-emerald-500/30 px-2.5 py-0.5 rounded-full backdrop-blur-sm">
          {label}
        </span>
      )}
    </div>
  )
}

export default Holographic3DCore
