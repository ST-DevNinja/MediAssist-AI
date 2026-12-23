import React, { useState } from 'react'
import { motion } from 'framer-motion'

interface Tilt3DCardProps {
  children: React.ReactNode
  className?: string
  onClick?: () => void
}

/**
 * Interactive 3D perspective card with real mouse-tracked tilt and dynamic specular glare.
 */
export const Tilt3DCard: React.FC<Tilt3DCardProps> = ({ children, className = '', onClick }) => {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, active: false })

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const px = (e.clientX - rect.left) / rect.width
    const py = (e.clientY - rect.top) / rect.height
    setTilt({
      rx: (0.5 - py) * 14,
      ry: (px - 0.5) * 14,
      gx: px * 100,
      gy: py * 100,
      active: true,
    })
  }

  const handleLeave = () => {
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, active: false })
  }

  return (
    <div style={{ perspective: 1100 }} className="h-full" onClick={onClick}>
      <motion.div
        onMouseMove={handleMove}
        onMouseLeave={handleLeave}
        animate={{
          rotateX: tilt.rx,
          rotateY: tilt.ry,
          scale: tilt.active ? 1.025 : 1,
        }}
        transition={{ type: 'spring', stiffness: 260, damping: 22 }}
        style={{ transformStyle: 'preserve-3d' }}
        className={`relative h-full overflow-hidden ${className}`}
      >
        {/* Dynamic specular spotlight glare */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-200"
          style={{
            opacity: tilt.active ? 1 : 0,
            background: `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(16, 185, 129, 0.16), transparent 60%)`,
          }}
        />
        <div style={{ transform: 'translateZ(18px)' }} className="relative z-10 h-full">
          {children}
        </div>
      </motion.div>
    </div>
  )
}

export default Tilt3DCard
