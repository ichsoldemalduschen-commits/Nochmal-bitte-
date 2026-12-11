/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace']
      },
      colors: {
        canvas: '#14171D',
        surface: '#1C2028',
        anthracite: {
          main: '#14171D',
          card: '#1C2028',
          sub: '#252A34'
        },
        neptune: {
          base: '#0F4C5C',
          surface: '#163A44',
          highlight: '#3B8B9E'
        },
        petrol: {
          primary: '#14B8A6',
          highlight: '#2DD4BF'
        },
        sage: {
          base: '#2E9E6B',
          light: '#34D399'
        },
        honey: '#E5A93C'
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' }
        }
      },
      animation: {
        fadeIn: 'fadeIn 0.2s cubic-bezier(0.22, 1, 0.36, 1) forwards'
      }
    }
  },
  plugins: []
};