(function(){
// Watermark logo (logos/logo.svg), preloaded for use in canvas/SVG exports
const WM_LOGO_SRC = 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNTEyIiBoZWlnaHQ9IjUxMiIgdmlld0JveD0iMCAwIDY4MCA2ODAiIHJvbGU9ImltZyIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KICA8dGl0bGU+QXJjaGVkIEEgTG9nbzwvdGl0bGU+CiAgPGRlc2M+QSBzbGVlayB3aGl0ZSBsZXR0ZXIgQSB3aG9zZSBsZWdzIGZvbGxvdyB0aGUgY2lyY2xlIGN1cnZhdHVyZSwgc3Bhbm5pbmcgODAlIG9mIHRoZSBjaXJjbGUgaGVpZ2h0PC9kZXNjPgoKICA8Y2lyY2xlIGN4PSIzNDAiIGN5PSIzNDAiIHI9IjMwMCIgZmlsbD0iIzAwNTJjYyIvPgoKICA8IS0tIExlZnQgbGVnOiAxMTPCsCB0byAyNDXCsCBjbG9ja3dpc2Ugb24gcj0yNTAgLS0+CiAgPHBhdGggZD0iTSAyNDIsNTcwIEEgMjUwLDI1MCAwIDAgMSAyMzQsMTEzIiBmaWxsPSJub25lIiBzdHJva2U9IndoaXRlIiBzdHJva2Utd2lkdGg9IjQ2IiBzdHJva2UtbGluZWNhcD0iYnV0dCIvPgoKICA8IS0tIFRvcCBhcmNoOiAyNDXCsCB0byAyOTXCsCBjbG9ja3dpc2Ugb24gcj0yNTAgLS0+CiAgPHBhdGggZD0iTSAyMzQsMTEzIEEgMjUwLDI1MCAwIDAgMSA0NDYsMTEzIiBmaWxsPSJub25lIiBzdHJva2U9IndoaXRlIiBzdHJva2Utd2lkdGg9IjQ2IiBzdHJva2UtbGluZWNhcD0iYnV0dCIvPgoKICA8IS0tIFJpZ2h0IGxlZzogMjk1wrAgdG8gNjfCsCBjbG9ja3dpc2Ugb24gcj0yNTAgLS0+CiAgPHBhdGggZD0iTSA0NDYsMTEzIEEgMjUwLDI1MCAwIDAgMSA0MzgsNTcwIiBmaWxsPSJub25lIiBzdHJva2U9IndoaXRlIiBzdHJva2Utd2lkdGg9IjQ2IiBzdHJva2UtbGluZWNhcD0iYnV0dCIvPgoKICA8IS0tIENyb3NzYmFyIC0tPgogIDxsaW5lIHgxPSIxMTMiIHkxPSIzNTQiIHgyPSI1NjciIHkyPSIzNTQiIHN0cm9rZT0id2hpdGUiIHN0cm9rZS13aWR0aD0iNDIiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPgo8L3N2Zz4K';
// Watermark wordmark ("Made using tool.adjiebrotots.com/pisahvsgabung") baked to DM Sans 500 glyph
// outlines by _ref/bake-watermark.py. Edit there + re-run, not here.
const WM_PATH = "M0.82 0V-7.7H2.12L4.66 -2.48L7.19 -7.7H8.49V0H7.39V-5.76L5.08 -1.04H4.24L1.92 -5.74V0ZM11.9 0.13Q11.24 0.13 10.79 -0.11Q10.35 -0.35 10.13 -0.75Q9.91 -1.15 9.91 -1.62Q9.91 -2.17 10.19 -2.56Q10.47 -2.96 11 -3.17Q11.53 -3.38 12.26 -3.38H13.68Q13.68 -3.89 13.55 -4.23Q13.43 -4.57 13.15 -4.74Q12.87 -4.9 12.42 -4.9Q11.94 -4.9 11.61 -4.68Q11.27 -4.45 11.19 -4H10.09Q10.15 -4.58 10.48 -4.98Q10.8 -5.39 11.31 -5.6Q11.82 -5.82 12.42 -5.82Q13.2 -5.82 13.73 -5.54Q14.25 -5.27 14.52 -4.77Q14.78 -4.27 14.78 -3.58V0H13.82L13.73 -0.94Q13.62 -0.72 13.45 -0.52Q13.28 -0.33 13.05 -0.18Q12.83 -0.03 12.54 0.05Q12.25 0.13 11.9 0.13ZM12.11 -0.76Q12.45 -0.76 12.73 -0.91Q13.01 -1.05 13.22 -1.31Q13.42 -1.56 13.54 -1.87Q13.65 -2.19 13.66 -2.54V-2.6H12.37Q11.9 -2.6 11.61 -2.49Q11.32 -2.37 11.19 -2.16Q11.06 -1.95 11.06 -1.69Q11.06 -1.4 11.19 -1.2Q11.31 -0.99 11.55 -0.88Q11.78 -0.76 12.11 -0.76ZM18.67 0.13Q17.9 0.13 17.3 -0.25Q16.71 -0.64 16.38 -1.31Q16.05 -1.99 16.05 -2.84Q16.05 -3.71 16.38 -4.38Q16.72 -5.05 17.32 -5.43Q17.92 -5.82 18.71 -5.82Q19.35 -5.82 19.83 -5.56Q20.31 -5.31 20.59 -4.84V-7.92H21.69V0H20.7L20.6 -0.87Q20.43 -0.61 20.17 -0.38Q19.91 -0.15 19.54 -0.01Q19.17 0.13 18.67 0.13ZM18.87 -0.82Q19.39 -0.82 19.77 -1.07Q20.16 -1.32 20.37 -1.78Q20.58 -2.23 20.58 -2.84Q20.58 -3.46 20.37 -3.91Q20.16 -4.37 19.77 -4.61Q19.39 -4.86 18.87 -4.86Q18.38 -4.86 18 -4.61Q17.61 -4.37 17.39 -3.91Q17.17 -3.46 17.17 -2.85Q17.17 -2.23 17.39 -1.78Q17.61 -1.32 18 -1.07Q18.38 -0.82 18.87 -0.82ZM25.7 0.13Q24.91 0.13 24.3 -0.24Q23.69 -0.61 23.35 -1.27Q23 -1.94 23 -2.83Q23 -3.72 23.34 -4.4Q23.68 -5.07 24.3 -5.44Q24.91 -5.82 25.71 -5.82Q26.55 -5.82 27.12 -5.45Q27.7 -5.08 28.01 -4.46Q28.31 -3.84 28.31 -3.09Q28.31 -2.98 28.31 -2.86Q28.31 -2.74 28.3 -2.59H23.81V-3.36H27.22Q27.2 -4.1 26.77 -4.5Q26.34 -4.91 25.7 -4.91Q25.26 -4.91 24.89 -4.7Q24.53 -4.49 24.3 -4.08Q24.08 -3.67 24.08 -3.05V-2.74Q24.08 -2.11 24.3 -1.67Q24.52 -1.23 24.88 -1.01Q25.25 -0.78 25.69 -0.78Q26.24 -0.78 26.57 -1Q26.9 -1.22 27.05 -1.61H28.16Q28.01 -1.11 27.68 -0.72Q27.34 -0.32 26.84 -0.1Q26.34 0.13 25.7 0.13ZM34.49 0.13Q33.84 0.13 33.36 -0.12Q32.89 -0.37 32.63 -0.88Q32.37 -1.4 32.37 -2.16V-5.69H33.47V-2.29Q33.47 -1.54 33.81 -1.17Q34.16 -0.8 34.78 -0.8Q35.2 -0.8 35.54 -1Q35.87 -1.19 36.07 -1.56Q36.27 -1.94 36.27 -2.48V-5.69H37.37V0H36.39L36.31 -0.92Q36.08 -0.43 35.6 -0.15Q35.12 0.13 34.49 0.13ZM41.04 0.13Q40.28 0.13 39.75 -0.11Q39.22 -0.34 38.94 -0.77Q38.66 -1.19 38.6 -1.75H39.72Q39.76 -1.48 39.92 -1.26Q40.07 -1.03 40.35 -0.9Q40.63 -0.76 41.04 -0.76Q41.4 -0.76 41.64 -0.87Q41.88 -0.97 42 -1.16Q42.12 -1.34 42.12 -1.58Q42.12 -1.9 41.97 -2.07Q41.82 -2.25 41.53 -2.35Q41.24 -2.44 40.82 -2.5Q40.37 -2.58 40 -2.69Q39.63 -2.81 39.36 -3Q39.08 -3.19 38.94 -3.48Q38.79 -3.77 38.79 -4.17Q38.79 -4.65 39.04 -5.02Q39.3 -5.4 39.78 -5.61Q40.26 -5.82 40.91 -5.82Q41.87 -5.82 42.42 -5.38Q42.98 -4.95 43.08 -4.16H42.02Q41.96 -4.52 41.67 -4.72Q41.38 -4.92 40.9 -4.92Q40.4 -4.92 40.14 -4.74Q39.88 -4.55 39.88 -4.24Q39.88 -4.02 40.01 -3.85Q40.14 -3.68 40.42 -3.56Q40.71 -3.44 41.17 -3.37Q41.82 -3.27 42.28 -3.1Q42.74 -2.93 42.99 -2.59Q43.25 -2.26 43.24 -1.66Q43.24 -1.1 42.97 -0.7Q42.69 -0.3 42.2 -0.08Q41.71 0.13 41.04 0.13ZM44.65 0V-5.69H45.75V0ZM45.2 -6.69Q44.89 -6.69 44.68 -6.89Q44.48 -7.09 44.48 -7.39Q44.48 -7.69 44.68 -7.88Q44.89 -8.07 45.2 -8.07Q45.51 -8.07 45.72 -7.88Q45.93 -7.69 45.93 -7.39Q45.93 -7.09 45.72 -6.89Q45.51 -6.69 45.2 -6.69ZM47.35 0V-5.69H48.33L48.4 -4.77Q48.65 -5.26 49.13 -5.54Q49.61 -5.82 50.24 -5.82Q50.89 -5.82 51.37 -5.56Q51.84 -5.31 52.1 -4.79Q52.36 -4.28 52.36 -3.51V0H51.26V-3.4Q51.26 -4.13 50.91 -4.51Q50.57 -4.88 49.94 -4.88Q49.53 -4.88 49.19 -4.69Q48.85 -4.49 48.65 -4.12Q48.45 -3.74 48.45 -3.2V0ZM56.14 2.55Q55.35 2.55 54.77 2.36Q54.18 2.17 53.85 1.77Q53.53 1.38 53.53 0.8Q53.53 0.49 53.66 0.18Q53.8 -0.13 54.09 -0.41Q54.39 -0.68 54.89 -0.9L55.55 -0.41Q54.96 -0.19 54.77 0.1Q54.57 0.4 54.57 0.69Q54.57 1.02 54.77 1.24Q54.97 1.46 55.32 1.57Q55.67 1.68 56.13 1.68Q56.58 1.68 56.91 1.56Q57.23 1.45 57.41 1.23Q57.59 1.01 57.59 0.72Q57.59 0.32 57.32 0.08Q57.06 -0.15 56.27 -0.19Q55.64 -0.24 55.19 -0.32Q54.75 -0.4 54.45 -0.5Q54.14 -0.61 53.94 -0.75Q53.73 -0.88 53.58 -1.02V-1.28L54.7 -2.39L55.62 -2.09L54.38 -0.99L54.61 -1.5Q54.73 -1.42 54.84 -1.35Q54.96 -1.28 55.15 -1.22Q55.33 -1.16 55.66 -1.11Q55.99 -1.06 56.52 -1.02Q57.29 -0.96 57.75 -0.76Q58.22 -0.55 58.43 -0.19Q58.64 0.17 58.64 0.68Q58.64 1.16 58.38 1.58Q58.12 2.01 57.56 2.28Q57.01 2.55 56.14 2.55ZM56.13 -1.75Q55.43 -1.75 54.94 -2.01Q54.45 -2.28 54.19 -2.75Q53.93 -3.21 53.93 -3.78Q53.93 -4.36 54.19 -4.81Q54.45 -5.27 54.94 -5.55Q55.44 -5.82 56.13 -5.82Q56.84 -5.82 57.33 -5.55Q57.82 -5.27 58.08 -4.81Q58.33 -4.36 58.33 -3.78Q58.33 -3.21 58.08 -2.75Q57.82 -2.28 57.33 -2.01Q56.84 -1.75 56.13 -1.75ZM56.13 -2.62Q56.69 -2.62 57 -2.91Q57.32 -3.2 57.32 -3.78Q57.32 -4.35 57 -4.64Q56.69 -4.93 56.13 -4.93Q55.6 -4.93 55.26 -4.64Q54.93 -4.35 54.93 -3.78Q54.93 -3.2 55.25 -2.91Q55.58 -2.62 56.13 -2.62ZM57.08 -4.82 56.81 -5.69H59.08V-4.94ZM65.36 0Q64.84 0 64.45 -0.16Q64.06 -0.33 63.85 -0.71Q63.65 -1.1 63.65 -1.76V-4.76H62.66V-5.69H63.65L63.78 -7.14H64.75V-5.69H66.33V-4.76H64.75V-1.75Q64.75 -1.28 64.94 -1.11Q65.14 -0.94 65.62 -0.94H66.3V0ZM70.12 0.13Q69.32 0.13 68.7 -0.24Q68.08 -0.61 67.73 -1.28Q67.38 -1.95 67.38 -2.84Q67.38 -3.74 67.73 -4.41Q68.08 -5.08 68.71 -5.45Q69.34 -5.82 70.13 -5.82Q70.94 -5.82 71.56 -5.45Q72.18 -5.08 72.53 -4.41Q72.88 -3.74 72.88 -2.84Q72.88 -1.95 72.53 -1.28Q72.17 -0.61 71.55 -0.24Q70.93 0.13 70.12 0.13ZM70.12 -0.81Q70.58 -0.81 70.95 -1.04Q71.32 -1.27 71.54 -1.72Q71.76 -2.17 71.76 -2.84Q71.76 -3.52 71.54 -3.97Q71.33 -4.42 70.96 -4.65Q70.59 -4.87 70.14 -4.87Q69.69 -4.87 69.31 -4.65Q68.94 -4.42 68.72 -3.97Q68.5 -3.52 68.5 -2.84Q68.5 -2.17 68.72 -1.72Q68.94 -1.27 69.3 -1.04Q69.67 -0.81 70.12 -0.81ZM76.73 0.13Q75.93 0.13 75.31 -0.24Q74.69 -0.61 74.34 -1.28Q73.99 -1.95 73.99 -2.84Q73.99 -3.74 74.34 -4.41Q74.7 -5.08 75.32 -5.45Q75.95 -5.82 76.75 -5.82Q77.55 -5.82 78.17 -5.45Q78.79 -5.08 79.14 -4.41Q79.49 -3.74 79.49 -2.84Q79.49 -1.95 79.14 -1.28Q78.78 -0.61 78.16 -0.24Q77.54 0.13 76.73 0.13ZM76.73 -0.81Q77.19 -0.81 77.56 -1.04Q77.93 -1.27 78.15 -1.72Q78.37 -2.17 78.37 -2.84Q78.37 -3.52 78.15 -3.97Q77.94 -4.42 77.57 -4.65Q77.21 -4.87 76.75 -4.87Q76.3 -4.87 75.93 -4.65Q75.55 -4.42 75.33 -3.97Q75.11 -3.52 75.11 -2.84Q75.11 -2.17 75.33 -1.72Q75.55 -1.27 75.91 -1.04Q76.28 -0.81 76.73 -0.81ZM80.81 0V-7.92H81.91V0ZM83.9 0.05Q83.59 0.05 83.39 -0.15Q83.18 -0.35 83.18 -0.64Q83.18 -0.94 83.39 -1.14Q83.59 -1.34 83.9 -1.34Q84.22 -1.34 84.42 -1.14Q84.62 -0.94 84.62 -0.64Q84.62 -0.35 84.42 -0.15Q84.22 0.05 83.9 0.05ZM87.71 0.13Q87.04 0.13 86.59 -0.11Q86.15 -0.35 85.93 -0.75Q85.71 -1.15 85.71 -1.62Q85.71 -2.17 85.99 -2.56Q86.27 -2.96 86.8 -3.17Q87.33 -3.38 88.06 -3.38H89.48Q89.48 -3.89 89.35 -4.23Q89.23 -4.57 88.95 -4.74Q88.67 -4.9 88.22 -4.9Q87.74 -4.9 87.41 -4.68Q87.07 -4.45 86.99 -4H85.89Q85.95 -4.58 86.28 -4.98Q86.6 -5.39 87.11 -5.6Q87.62 -5.82 88.22 -5.82Q89 -5.82 89.53 -5.54Q90.05 -5.27 90.32 -4.77Q90.58 -4.27 90.58 -3.58V0H89.62L89.53 -0.94Q89.42 -0.72 89.25 -0.52Q89.08 -0.33 88.85 -0.18Q88.63 -0.03 88.34 0.05Q88.05 0.13 87.71 0.13ZM87.91 -0.76Q88.25 -0.76 88.53 -0.91Q88.81 -1.05 89.02 -1.31Q89.23 -1.56 89.34 -1.87Q89.45 -2.19 89.46 -2.54V-2.6H88.17Q87.7 -2.6 87.41 -2.49Q87.12 -2.37 86.99 -2.16Q86.87 -1.95 86.87 -1.69Q86.87 -1.4 86.99 -1.2Q87.11 -0.99 87.35 -0.88Q87.58 -0.76 87.91 -0.76ZM94.47 0.13Q93.7 0.13 93.1 -0.25Q92.51 -0.64 92.18 -1.31Q91.85 -1.99 91.85 -2.84Q91.85 -3.71 92.18 -4.38Q92.52 -5.05 93.12 -5.43Q93.72 -5.82 94.51 -5.82Q95.15 -5.82 95.63 -5.56Q96.11 -5.31 96.39 -4.84V-7.92H97.49V0H96.5L96.4 -0.87Q96.23 -0.61 95.97 -0.38Q95.71 -0.15 95.34 -0.01Q94.97 0.13 94.47 0.13ZM94.67 -0.82Q95.19 -0.82 95.57 -1.07Q95.96 -1.32 96.17 -1.78Q96.38 -2.23 96.38 -2.84Q96.38 -3.46 96.17 -3.91Q95.96 -4.37 95.57 -4.61Q95.19 -4.86 94.67 -4.86Q94.18 -4.86 93.8 -4.61Q93.41 -4.37 93.19 -3.91Q92.97 -3.46 92.97 -2.85Q92.97 -2.23 93.19 -1.78Q93.41 -1.32 93.8 -1.07Q94.18 -0.82 94.67 -0.82ZM97.96 2.42V1.48H98.39Q98.79 1.48 98.96 1.32Q99.12 1.16 99.12 0.77V-5.69H100.22V0.79Q100.22 1.37 100.03 1.73Q99.83 2.08 99.46 2.25Q99.09 2.42 98.56 2.42ZM99.68 -6.69Q99.37 -6.69 99.16 -6.89Q98.96 -7.09 98.96 -7.39Q98.96 -7.69 99.16 -7.88Q99.37 -8.07 99.68 -8.07Q99.99 -8.07 100.2 -7.88Q100.4 -7.69 100.4 -7.39Q100.4 -7.09 100.2 -6.89Q99.99 -6.69 99.68 -6.69ZM101.88 0V-5.69H102.98V0ZM102.44 -6.69Q102.12 -6.69 101.92 -6.89Q101.71 -7.09 101.71 -7.39Q101.71 -7.69 101.92 -7.88Q102.12 -8.07 102.44 -8.07Q102.74 -8.07 102.95 -7.88Q103.16 -7.69 103.16 -7.39Q103.16 -7.09 102.95 -6.89Q102.74 -6.69 102.44 -6.69ZM107.06 0.13Q106.27 0.13 105.66 -0.24Q105.06 -0.61 104.71 -1.27Q104.37 -1.94 104.37 -2.83Q104.37 -3.72 104.71 -4.4Q105.05 -5.07 105.66 -5.44Q106.28 -5.82 107.08 -5.82Q107.91 -5.82 108.49 -5.45Q109.07 -5.08 109.37 -4.46Q109.68 -3.84 109.68 -3.09Q109.68 -2.98 109.68 -2.86Q109.68 -2.74 109.66 -2.59H105.18V-3.36H108.59Q108.56 -4.1 108.13 -4.5Q107.71 -4.91 107.07 -4.91Q106.63 -4.91 106.26 -4.7Q105.89 -4.49 105.67 -4.08Q105.45 -3.67 105.45 -3.05V-2.74Q105.45 -2.11 105.67 -1.67Q105.89 -1.23 106.25 -1.01Q106.62 -0.78 107.06 -0.78Q107.61 -0.78 107.94 -1Q108.26 -1.22 108.42 -1.61H109.52Q109.38 -1.11 109.05 -0.72Q108.71 -0.32 108.21 -0.1Q107.71 0.13 107.06 0.13ZM113.95 0.13Q113.46 0.13 113.09 -0.01Q112.73 -0.15 112.47 -0.37Q112.2 -0.6 112.04 -0.84L111.93 0H110.94V-7.92H112.04V-4.82Q112.31 -5.29 112.8 -5.55Q113.29 -5.82 113.93 -5.82Q114.72 -5.82 115.32 -5.44Q115.92 -5.05 116.25 -4.39Q116.58 -3.72 116.58 -2.86Q116.58 -2 116.25 -1.32Q115.92 -0.64 115.33 -0.26Q114.74 0.13 113.95 0.13ZM113.76 -0.82Q114.25 -0.82 114.63 -1.07Q115.02 -1.32 115.24 -1.77Q115.46 -2.23 115.46 -2.84Q115.46 -3.46 115.24 -3.91Q115.02 -4.37 114.63 -4.61Q114.25 -4.86 113.76 -4.86Q113.25 -4.86 112.86 -4.61Q112.47 -4.37 112.26 -3.91Q112.05 -3.46 112.05 -2.84Q112.05 -2.23 112.26 -1.77Q112.47 -1.32 112.86 -1.07Q113.25 -0.82 113.76 -0.82ZM117.9 0V-5.69H118.89L118.98 -4.65Q119.18 -5.03 119.49 -5.29Q119.8 -5.55 120.24 -5.68Q120.67 -5.82 121.2 -5.82V-4.66H120.66Q120.33 -4.66 120.03 -4.58Q119.74 -4.5 119.5 -4.3Q119.27 -4.11 119.14 -3.79Q119 -3.46 119 -2.96V0ZM124.78 0.13Q123.98 0.13 123.36 -0.24Q122.73 -0.61 122.38 -1.28Q122.03 -1.95 122.03 -2.84Q122.03 -3.74 122.39 -4.41Q122.74 -5.08 123.37 -5.45Q124 -5.82 124.79 -5.82Q125.6 -5.82 126.22 -5.45Q126.84 -5.08 127.19 -4.41Q127.54 -3.74 127.54 -2.84Q127.54 -1.95 127.18 -1.28Q126.83 -0.61 126.21 -0.24Q125.58 0.13 124.78 0.13ZM124.78 -0.81Q125.24 -0.81 125.61 -1.04Q125.98 -1.27 126.2 -1.72Q126.41 -2.17 126.41 -2.84Q126.41 -3.52 126.2 -3.97Q125.99 -4.42 125.62 -4.65Q125.25 -4.87 124.79 -4.87Q124.35 -4.87 123.97 -4.65Q123.6 -4.42 123.38 -3.97Q123.16 -3.52 123.16 -2.84Q123.16 -2.17 123.38 -1.72Q123.59 -1.27 123.96 -1.04Q124.33 -0.81 124.78 -0.81ZM131.18 0Q130.66 0 130.27 -0.16Q129.89 -0.33 129.68 -0.71Q129.47 -1.1 129.47 -1.76V-4.76H128.48V-5.69H129.47L129.61 -7.14H130.57V-5.69H132.15V-4.76H130.57V-1.75Q130.57 -1.28 130.77 -1.11Q130.96 -0.94 131.45 -0.94H132.13V0ZM135.94 0.13Q135.14 0.13 134.52 -0.24Q133.9 -0.61 133.55 -1.28Q133.2 -1.95 133.2 -2.84Q133.2 -3.74 133.55 -4.41Q133.91 -5.08 134.53 -5.45Q135.16 -5.82 135.96 -5.82Q136.77 -5.82 137.39 -5.45Q138 -5.08 138.35 -4.41Q138.7 -3.74 138.7 -2.84Q138.7 -1.95 138.35 -1.28Q137.99 -0.61 137.37 -0.24Q136.75 0.13 135.94 0.13ZM135.94 -0.81Q136.4 -0.81 136.77 -1.04Q137.14 -1.27 137.36 -1.72Q137.58 -2.17 137.58 -2.84Q137.58 -3.52 137.37 -3.97Q137.15 -4.42 136.79 -4.65Q136.42 -4.87 135.96 -4.87Q135.51 -4.87 135.14 -4.65Q134.77 -4.42 134.54 -3.97Q134.32 -3.52 134.32 -2.84Q134.32 -2.17 134.54 -1.72Q134.76 -1.27 135.13 -1.04Q135.49 -0.81 135.94 -0.81ZM142.35 0Q141.82 0 141.44 -0.16Q141.05 -0.33 140.84 -0.71Q140.64 -1.1 140.64 -1.76V-4.76H139.65V-5.69H140.64L140.77 -7.14H141.74V-5.69H143.32V-4.76H141.74V-1.75Q141.74 -1.28 141.93 -1.11Q142.13 -0.94 142.61 -0.94H143.29V0ZM146.72 0.13Q145.95 0.13 145.43 -0.11Q144.9 -0.34 144.62 -0.77Q144.34 -1.19 144.28 -1.75H145.39Q145.44 -1.48 145.59 -1.26Q145.75 -1.03 146.03 -0.9Q146.31 -0.76 146.72 -0.76Q147.07 -0.76 147.31 -0.87Q147.55 -0.97 147.68 -1.16Q147.8 -1.34 147.8 -1.58Q147.8 -1.9 147.65 -2.07Q147.5 -2.25 147.21 -2.35Q146.92 -2.44 146.5 -2.5Q146.05 -2.58 145.68 -2.69Q145.31 -2.81 145.03 -3Q144.76 -3.19 144.61 -3.48Q144.46 -3.77 144.46 -4.17Q144.46 -4.65 144.72 -5.02Q144.98 -5.4 145.46 -5.61Q145.93 -5.82 146.59 -5.82Q147.54 -5.82 148.1 -5.38Q148.66 -4.95 148.76 -4.16H147.7Q147.64 -4.52 147.35 -4.72Q147.06 -4.92 146.58 -4.92Q146.08 -4.92 145.82 -4.74Q145.56 -4.55 145.56 -4.24Q145.56 -4.02 145.68 -3.85Q145.81 -3.68 146.1 -3.56Q146.39 -3.44 146.85 -3.37Q147.49 -3.27 147.96 -3.1Q148.42 -2.93 148.67 -2.59Q148.92 -2.26 148.92 -1.66Q148.92 -1.1 148.64 -0.7Q148.37 -0.3 147.88 -0.08Q147.39 0.13 146.72 0.13ZM150.72 0.05Q150.4 0.05 150.2 -0.15Q150 -0.35 150 -0.64Q150 -0.94 150.2 -1.14Q150.4 -1.34 150.72 -1.34Q151.04 -1.34 151.23 -1.14Q151.43 -0.94 151.43 -0.64Q151.43 -0.35 151.23 -0.15Q151.04 0.05 150.72 0.05ZM155.25 0.13Q154.45 0.13 153.82 -0.24Q153.19 -0.62 152.84 -1.29Q152.48 -1.95 152.48 -2.83Q152.48 -3.73 152.84 -4.4Q153.19 -5.07 153.82 -5.44Q154.45 -5.82 155.25 -5.82Q156.27 -5.82 156.95 -5.28Q157.63 -4.75 157.82 -3.83H156.68Q156.57 -4.33 156.17 -4.6Q155.78 -4.88 155.24 -4.88Q154.78 -4.88 154.4 -4.64Q154.03 -4.41 153.82 -3.96Q153.61 -3.51 153.61 -2.84Q153.61 -2.35 153.73 -1.97Q153.85 -1.58 154.07 -1.32Q154.29 -1.07 154.59 -0.93Q154.89 -0.8 155.24 -0.8Q155.6 -0.8 155.9 -0.92Q156.19 -1.05 156.4 -1.29Q156.61 -1.53 156.68 -1.86H157.82Q157.64 -0.96 156.95 -0.41Q156.26 0.13 155.25 0.13ZM161.67 0.13Q160.87 0.13 160.25 -0.24Q159.63 -0.61 159.28 -1.28Q158.93 -1.95 158.93 -2.84Q158.93 -3.74 159.28 -4.41Q159.64 -5.08 160.26 -5.45Q160.89 -5.82 161.69 -5.82Q162.5 -5.82 163.11 -5.45Q163.73 -5.08 164.08 -4.41Q164.43 -3.74 164.43 -2.84Q164.43 -1.95 164.08 -1.28Q163.72 -0.61 163.1 -0.24Q162.48 0.13 161.67 0.13ZM161.67 -0.81Q162.13 -0.81 162.5 -1.04Q162.87 -1.27 163.09 -1.72Q163.31 -2.17 163.31 -2.84Q163.31 -3.52 163.1 -3.97Q162.88 -4.42 162.52 -4.65Q162.15 -4.87 161.69 -4.87Q161.24 -4.87 160.87 -4.65Q160.49 -4.42 160.27 -3.97Q160.05 -3.52 160.05 -2.84Q160.05 -2.17 160.27 -1.72Q160.49 -1.27 160.86 -1.04Q161.22 -0.81 161.67 -0.81ZM165.75 0V-5.69H166.74L166.81 -4.91Q167.07 -5.33 167.52 -5.58Q167.96 -5.82 168.49 -5.82Q168.9 -5.82 169.24 -5.71Q169.57 -5.59 169.83 -5.37Q170.08 -5.14 170.24 -4.8Q170.54 -5.29 171.03 -5.55Q171.52 -5.82 172.08 -5.82Q172.74 -5.82 173.21 -5.56Q173.68 -5.3 173.92 -4.78Q174.17 -4.27 174.17 -3.5V0H173.08V-3.39Q173.08 -4.13 172.77 -4.51Q172.45 -4.88 171.88 -4.88Q171.49 -4.88 171.18 -4.68Q170.87 -4.49 170.69 -4.1Q170.51 -3.72 170.51 -3.17V0H169.42V-3.39Q169.42 -4.13 169.1 -4.51Q168.78 -4.88 168.21 -4.88Q167.84 -4.88 167.53 -4.68Q167.22 -4.49 167.04 -4.1Q166.85 -3.72 166.85 -3.17V0ZM175.19 1.11 177.95 -8.46H179.02L176.27 1.11ZM180.1 2.42V-5.69H181.09L181.19 -4.83Q181.37 -5.1 181.63 -5.32Q181.89 -5.55 182.26 -5.68Q182.63 -5.82 183.11 -5.82Q183.9 -5.82 184.49 -5.43Q185.08 -5.04 185.41 -4.37Q185.74 -3.7 185.74 -2.83Q185.74 -1.98 185.4 -1.31Q185.07 -0.64 184.47 -0.25Q183.88 0.13 183.11 0.13Q182.45 0.13 181.96 -0.13Q181.47 -0.39 181.2 -0.85V2.42ZM182.92 -0.82Q183.41 -0.82 183.79 -1.07Q184.17 -1.32 184.4 -1.77Q184.62 -2.23 184.62 -2.84Q184.62 -3.46 184.4 -3.91Q184.17 -4.37 183.79 -4.61Q183.41 -4.86 182.92 -4.86Q182.4 -4.86 182.02 -4.61Q181.63 -4.37 181.42 -3.91Q181.21 -3.46 181.21 -2.84Q181.21 -2.23 181.42 -1.77Q181.63 -1.32 182.02 -1.07Q182.4 -0.82 182.92 -0.82ZM187.13 0V-5.69H188.23V0ZM187.69 -6.69Q187.37 -6.69 187.17 -6.89Q186.96 -7.09 186.96 -7.39Q186.96 -7.69 187.17 -7.88Q187.37 -8.07 187.69 -8.07Q187.99 -8.07 188.2 -7.88Q188.41 -7.69 188.41 -7.39Q188.41 -7.09 188.2 -6.89Q187.99 -6.69 187.69 -6.69ZM191.97 0.13Q191.21 0.13 190.68 -0.11Q190.16 -0.34 189.87 -0.77Q189.59 -1.19 189.53 -1.75H190.65Q190.69 -1.48 190.85 -1.26Q191 -1.03 191.28 -0.9Q191.56 -0.76 191.97 -0.76Q192.33 -0.76 192.57 -0.87Q192.81 -0.97 192.93 -1.16Q193.05 -1.34 193.05 -1.58Q193.05 -1.9 192.9 -2.07Q192.75 -2.25 192.46 -2.35Q192.17 -2.44 191.75 -2.5Q191.31 -2.58 190.93 -2.69Q190.56 -2.81 190.29 -3Q190.01 -3.19 189.87 -3.48Q189.72 -3.77 189.72 -4.17Q189.72 -4.65 189.98 -5.02Q190.23 -5.4 190.71 -5.61Q191.19 -5.82 191.84 -5.82Q192.8 -5.82 193.36 -5.38Q193.91 -4.95 194.01 -4.16H192.95Q192.89 -4.52 192.6 -4.72Q192.31 -4.92 191.83 -4.92Q191.33 -4.92 191.07 -4.74Q190.81 -4.55 190.81 -4.24Q190.81 -4.02 190.94 -3.85Q191.07 -3.68 191.35 -3.56Q191.64 -3.44 192.1 -3.37Q192.75 -3.27 193.21 -3.1Q193.67 -2.93 193.92 -2.59Q194.18 -2.26 194.17 -1.66Q194.17 -1.1 193.9 -0.7Q193.62 -0.3 193.13 -0.08Q192.64 0.13 191.97 0.13ZM197.33 0.13Q196.66 0.13 196.22 -0.11Q195.77 -0.35 195.55 -0.75Q195.34 -1.15 195.34 -1.62Q195.34 -2.17 195.62 -2.56Q195.9 -2.96 196.43 -3.17Q196.95 -3.38 197.69 -3.38H199.11Q199.11 -3.89 198.98 -4.23Q198.85 -4.57 198.58 -4.74Q198.3 -4.9 197.84 -4.9Q197.37 -4.9 197.03 -4.68Q196.7 -4.45 196.62 -4H195.52Q195.58 -4.58 195.9 -4.98Q196.23 -5.39 196.74 -5.6Q197.25 -5.82 197.85 -5.82Q198.63 -5.82 199.15 -5.54Q199.68 -5.27 199.94 -4.77Q200.21 -4.27 200.21 -3.58V0H199.25L199.16 -0.94Q199.05 -0.72 198.88 -0.52Q198.71 -0.33 198.48 -0.18Q198.25 -0.03 197.97 0.05Q197.68 0.13 197.33 0.13ZM197.54 -0.76Q197.88 -0.76 198.16 -0.91Q198.44 -1.05 198.65 -1.31Q198.85 -1.56 198.96 -1.87Q199.08 -2.19 199.09 -2.54V-2.6H197.79Q197.33 -2.6 197.04 -2.49Q196.75 -2.37 196.62 -2.16Q196.49 -1.95 196.49 -1.69Q196.49 -1.4 196.61 -1.2Q196.74 -0.99 196.97 -0.88Q197.21 -0.76 197.54 -0.76ZM201.69 0V-7.92H202.79V-4.79Q203.07 -5.27 203.56 -5.54Q204.04 -5.82 204.63 -5.82Q205.3 -5.82 205.77 -5.56Q206.24 -5.3 206.49 -4.78Q206.73 -4.26 206.73 -3.47V0H205.64V-3.35Q205.64 -4.11 205.3 -4.5Q204.96 -4.88 204.33 -4.88Q203.91 -4.88 203.56 -4.68Q203.21 -4.48 203 -4.09Q202.79 -3.7 202.79 -3.14V0ZM209.83 0 207.69 -5.69H208.85L210.48 -1.05L212.12 -5.69H213.26L211.12 0ZM216.4 0.13Q215.64 0.13 215.11 -0.11Q214.59 -0.34 214.3 -0.77Q214.02 -1.19 213.97 -1.75H215.08Q215.13 -1.48 215.28 -1.26Q215.43 -1.03 215.71 -0.9Q215.99 -0.76 216.41 -0.76Q216.76 -0.76 217 -0.87Q217.24 -0.97 217.36 -1.16Q217.48 -1.34 217.48 -1.58Q217.48 -1.9 217.33 -2.07Q217.18 -2.25 216.89 -2.35Q216.6 -2.44 216.18 -2.5Q215.74 -2.58 215.36 -2.69Q214.99 -2.81 214.72 -3Q214.45 -3.19 214.3 -3.48Q214.15 -3.77 214.15 -4.17Q214.15 -4.65 214.41 -5.02Q214.66 -5.4 215.14 -5.61Q215.62 -5.82 216.27 -5.82Q217.23 -5.82 217.79 -5.38Q218.35 -4.95 218.45 -4.16H217.38Q217.32 -4.52 217.03 -4.72Q216.74 -4.92 216.26 -4.92Q215.76 -4.92 215.5 -4.74Q215.24 -4.55 215.24 -4.24Q215.24 -4.02 215.37 -3.85Q215.5 -3.68 215.78 -3.56Q216.07 -3.44 216.53 -3.37Q217.18 -3.27 217.64 -3.1Q218.1 -2.93 218.36 -2.59Q218.61 -2.26 218.6 -1.66Q218.6 -1.1 218.33 -0.7Q218.06 -0.3 217.56 -0.08Q217.07 0.13 216.4 0.13ZM222.23 2.55Q221.44 2.55 220.85 2.36Q220.27 2.17 219.94 1.77Q219.62 1.38 219.62 0.8Q219.62 0.49 219.75 0.18Q219.89 -0.13 220.18 -0.41Q220.48 -0.68 220.98 -0.9L221.64 -0.41Q221.05 -0.19 220.85 0.1Q220.66 0.4 220.66 0.69Q220.66 1.02 220.86 1.24Q221.05 1.46 221.41 1.57Q221.76 1.68 222.22 1.68Q222.67 1.68 223 1.56Q223.32 1.45 223.5 1.23Q223.68 1.01 223.68 0.72Q223.68 0.32 223.41 0.08Q223.14 -0.15 222.36 -0.19Q221.73 -0.24 221.28 -0.32Q220.84 -0.4 220.53 -0.5Q220.23 -0.61 220.03 -0.75Q219.82 -0.88 219.67 -1.02V-1.28L220.79 -2.39L221.71 -2.09L220.47 -0.99L220.7 -1.5Q220.82 -1.42 220.93 -1.35Q221.05 -1.28 221.23 -1.22Q221.42 -1.16 221.75 -1.11Q222.08 -1.06 222.61 -1.02Q223.38 -0.96 223.84 -0.76Q224.31 -0.55 224.52 -0.19Q224.73 0.17 224.73 0.68Q224.73 1.16 224.47 1.58Q224.21 2.01 223.65 2.28Q223.1 2.55 222.23 2.55ZM222.22 -1.75Q221.52 -1.75 221.03 -2.01Q220.53 -2.28 220.28 -2.75Q220.02 -3.21 220.02 -3.78Q220.02 -4.36 220.28 -4.81Q220.54 -5.27 221.03 -5.55Q221.53 -5.82 222.22 -5.82Q222.93 -5.82 223.42 -5.55Q223.91 -5.27 224.16 -4.81Q224.42 -4.36 224.42 -3.78Q224.42 -3.21 224.16 -2.75Q223.91 -2.28 223.42 -2.01Q222.93 -1.75 222.22 -1.75ZM222.22 -2.62Q222.78 -2.62 223.09 -2.91Q223.41 -3.2 223.41 -3.78Q223.41 -4.35 223.09 -4.64Q222.78 -4.93 222.22 -4.93Q221.69 -4.93 221.35 -4.64Q221.02 -4.35 221.02 -3.78Q221.02 -3.2 221.34 -2.91Q221.67 -2.62 222.22 -2.62ZM223.17 -4.82 222.9 -5.69H225.17V-4.94ZM228.11 0.13Q227.44 0.13 227 -0.11Q226.55 -0.35 226.33 -0.75Q226.11 -1.15 226.11 -1.62Q226.11 -2.17 226.39 -2.56Q226.68 -2.96 227.2 -3.17Q227.73 -3.38 228.46 -3.38H229.88Q229.88 -3.89 229.76 -4.23Q229.63 -4.57 229.35 -4.74Q229.08 -4.9 228.62 -4.9Q228.15 -4.9 227.81 -4.68Q227.48 -4.45 227.39 -4H226.29Q226.36 -4.58 226.68 -4.98Q227.01 -5.39 227.52 -5.6Q228.03 -5.82 228.62 -5.82Q229.4 -5.82 229.93 -5.54Q230.46 -5.27 230.72 -4.77Q230.98 -4.27 230.98 -3.58V0H230.02L229.94 -0.94Q229.82 -0.72 229.65 -0.52Q229.48 -0.33 229.26 -0.18Q229.03 -0.03 228.74 0.05Q228.46 0.13 228.11 0.13ZM228.31 -0.76Q228.65 -0.76 228.94 -0.91Q229.22 -1.05 229.42 -1.31Q229.63 -1.56 229.74 -1.87Q229.86 -2.19 229.87 -2.54V-2.6H228.57Q228.11 -2.6 227.82 -2.49Q227.53 -2.37 227.4 -2.16Q227.27 -1.95 227.27 -1.69Q227.27 -1.4 227.39 -1.2Q227.51 -0.99 227.75 -0.88Q227.99 -0.76 228.31 -0.76ZM235.48 0.13Q234.99 0.13 234.62 -0.01Q234.25 -0.15 233.99 -0.37Q233.73 -0.6 233.56 -0.84L233.46 0H232.47V-7.92H233.57V-4.82Q233.84 -5.29 234.33 -5.55Q234.82 -5.82 235.46 -5.82Q236.25 -5.82 236.85 -5.44Q237.44 -5.05 237.78 -4.39Q238.11 -3.72 238.11 -2.86Q238.11 -2 237.78 -1.32Q237.45 -0.64 236.86 -0.26Q236.26 0.13 235.48 0.13ZM235.29 -0.82Q235.78 -0.82 236.16 -1.07Q236.54 -1.32 236.77 -1.77Q236.99 -2.23 236.99 -2.84Q236.99 -3.46 236.77 -3.91Q236.54 -4.37 236.16 -4.61Q235.78 -4.86 235.29 -4.86Q234.77 -4.86 234.39 -4.61Q234 -4.37 233.79 -3.91Q233.58 -3.46 233.58 -2.84Q233.58 -2.23 233.79 -1.77Q234 -1.32 234.39 -1.07Q234.77 -0.82 235.29 -0.82ZM241.51 0.13Q240.86 0.13 240.38 -0.12Q239.91 -0.37 239.65 -0.88Q239.39 -1.4 239.39 -2.16V-5.69H240.49V-2.29Q240.49 -1.54 240.83 -1.17Q241.18 -0.8 241.8 -0.8Q242.22 -0.8 242.56 -1Q242.89 -1.19 243.09 -1.56Q243.29 -1.94 243.29 -2.48V-5.69H244.39V0H243.41L243.33 -0.92Q243.1 -0.43 242.62 -0.15Q242.14 0.13 241.51 0.13ZM245.92 0V-5.69H246.91L246.97 -4.77Q247.22 -5.26 247.7 -5.54Q248.18 -5.82 248.81 -5.82Q249.47 -5.82 249.94 -5.56Q250.41 -5.31 250.67 -4.79Q250.93 -4.28 250.93 -3.51V0H249.83V-3.4Q249.83 -4.13 249.49 -4.51Q249.14 -4.88 248.52 -4.88Q248.1 -4.88 247.76 -4.69Q247.42 -4.49 247.22 -4.12Q247.02 -3.74 247.02 -3.2V0ZM254.71 2.55Q253.93 2.55 253.34 2.36Q252.75 2.17 252.43 1.77Q252.1 1.38 252.1 0.8Q252.1 0.49 252.24 0.18Q252.37 -0.13 252.67 -0.41Q252.96 -0.68 253.46 -0.9L254.12 -0.41Q253.53 -0.19 253.34 0.1Q253.14 0.4 253.14 0.69Q253.14 1.02 253.34 1.24Q253.54 1.46 253.89 1.57Q254.24 1.68 254.7 1.68Q255.15 1.68 255.48 1.56Q255.81 1.45 255.98 1.23Q256.16 1.01 256.16 0.72Q256.16 0.32 255.89 0.08Q255.63 -0.15 254.85 -0.19Q254.21 -0.24 253.76 -0.32Q253.32 -0.4 253.02 -0.5Q252.72 -0.61 252.51 -0.75Q252.31 -0.88 252.16 -1.02V-1.28L253.27 -2.39L254.19 -2.09L252.95 -0.99L253.18 -1.5Q253.3 -1.42 253.42 -1.35Q253.53 -1.28 253.72 -1.22Q253.91 -1.16 254.23 -1.11Q254.56 -1.06 255.1 -1.02Q255.86 -0.96 256.32 -0.76Q256.79 -0.55 257 -0.19Q257.21 0.17 257.21 0.68Q257.21 1.16 256.95 1.58Q256.69 2.01 256.14 2.28Q255.58 2.55 254.71 2.55ZM254.7 -1.75Q254 -1.75 253.51 -2.01Q253.02 -2.28 252.76 -2.75Q252.5 -3.21 252.5 -3.78Q252.5 -4.36 252.76 -4.81Q253.02 -5.27 253.52 -5.55Q254.01 -5.82 254.7 -5.82Q255.41 -5.82 255.9 -5.55Q256.39 -5.27 256.65 -4.81Q256.9 -4.36 256.9 -3.78Q256.9 -3.21 256.65 -2.75Q256.39 -2.28 255.9 -2.01Q255.41 -1.75 254.7 -1.75ZM254.7 -2.62Q255.26 -2.62 255.58 -2.91Q255.89 -3.2 255.89 -3.78Q255.89 -4.35 255.58 -4.64Q255.26 -4.93 254.7 -4.93Q254.17 -4.93 253.83 -4.64Q253.5 -4.35 253.5 -3.78Q253.5 -3.2 253.83 -2.91Q254.16 -2.62 254.7 -2.62ZM255.65 -4.82 255.38 -5.69H257.66V-4.94Z";
const WM_PATH_W = 258.0;
const wmLogoImg = new Image();
wmLogoImg.src = WM_LOGO_SRC;
const _wmMeasureCtx = document.createElement('canvas').getContext('2d');
function measureWmText(text, font){ _wmMeasureCtx.font = font; return _wmMeasureCtx.measureText(text).width; }

const $ = id => document.getElementById(id);

/* ── Translations ── */
/* Two names, two meanings. The handles (pisahTax, kpiPisah, data-scenario="pisah",
   the "pisah" keys below) keep the names they were saved, shared and embedded
   with, but what they hold is the separate-ladder sum: the husband on PTKP K/n
   plus the wife's salary on TK/0. That is what Gabung Harta costs when the
   wife's salary comes from one employer, because UU PPh Pasal 8 ayat (1) makes
   that salary final instead of adding it to the husband's. The "gabung"
   handles hold the combined computation on PTKP K/I/n, which is how Pisah
   Harta (PH, and MT, the wife choosing to file on her own) is taxed under
   Pasal 8 ayat (3). So the words on screen say Gabung for the first and Pisah
   for the second. */
const LANG = {
  en: {
    subtitle: "Compare a married couple's Indonesian income tax filed jointly (Gabung Harta) or separately (Pisah Harta, PH or MT).",
    tabInputs: 'Household',
    tabAdvanced: 'PTKP & Brackets',
    groupFamily: 'Family',
    dependentsLabel: 'Dependants (tanggungan)',
    dependentsTip: 'Family members you support, such as children. Each one adds to the tax-free allowance (PTKP), and at most three count.',
    dep0: 'No dependants',
    dep1: '1 dependant',
    dep2: '2 dependants',
    dep3: '3 dependants',
    groupIncome: 'Income',
    inputMethodLabel: 'Enter income as',
    modeTotalBtn: 'Total and split',
    modeSplitBtn: 'Each spouse',
    unitPerYr: '/yr',
    totalSalaryLabel: 'Household gross salary (both spouses)',
    wifeShareLabel: "Wife's share of that salary",
    splitDerived: (h, w) => `Husband <b>${h}</b>, wife <b>${w}</b> a year.`,
    deductionLabel: 'Deductions, both spouses (pengurang)',
    deductionTip: 'Deductions such as iuran pensiun, taken off gross income before PTKP and split in proportion to what each spouse earns. Biaya jabatan has its own switch; with it off, include biaya jabatan here.',
    husbandSalaryLabel: "Husband's gross salary",
    wifeSalaryLabel: "Wife's gross salary",
    combinedPrefix: 'Together',
    combinedSuffix: "a year, wife's share",
    husbandDeductionLabel: "Husband's deductions (pengurang)",
    husbandDeductionTip: "Deductions such as iuran pensiun that come off the husband's gross income only, before PTKP. Biaya jabatan has its own switch.",
    wifeDeductionLabel: "Wife's deductions (pengurang)",
    wifeDeductionTip: "Deductions such as iuran pensiun that come off the wife's gross income only, before PTKP. Biaya jabatan has its own switch.",
    bjLabel: 'Biaya jabatan, worked out for you',
    bjTip: "5% of each spouse's gross salary, at most Rp 6,000,000 a year, taken off before PTKP beside the deductions above. Switch it off to enter your own.",
    ptkpSectionLabel: 'Tax-free allowance a year (PTKP)',
    ptkpTK0: 'Base, for each taxpayer (TK/0)',
    ptkpK: 'Added if married (K)',
    ptkpI: "Added when the wife's income is combined (I)",
    ptkpDep: 'Added for each dependant',
    ptkpComputedPrefix: "This household's PTKP under Gabung Harta:",
    ptkpHLabel: 'husband',
    ptkpWLabel: 'wife',
    ptkpGLabel: 'Pisah Harta (PH/MT):',
    bracketSectionLabel: 'Tax brackets (PPh 21)',
    bracketFrom: 'From (Rp)',
    bracketTo: 'Up to (Rp)',
    bracketRate: 'Rate (%)',
    bracketTip: 'Edit each threshold and rate. The "From" column fills itself in, and only the last bracket has no upper limit. Raising a limit past the ones beneath it deletes them.',
    infoBoxHtml: "<strong>Gabung Harta ({GABUNG}):</strong> The husband files one SPT for the family with PTKP {K}. A wife whose salary comes from one employer is taxed on it by that employer with her own PTKP {TK}, and that tax is final, so her salary climbs its own set of brackets.<br><br><strong>Pisah Harta, PH or MT ({KI}):</strong> Each spouse files their own SPT, but the tax is worked out on the couple's combined net income with PTKP {KI} (UU PPh Pasal 8 ayat 3) and shared by each spouse's net income. One set of brackets for all the income, and usually tax to top up when filing.",
    quickStartLabel: 'Quick Start',
    quickStartTip: 'Fills the Household tab with a worked example and puts PTKP and the brackets back to the statutory values. Equal incomes is the example the page opens with.',
    qsEven: 'Equal incomes, no children',
    qsEvenTip: 'Rp 500 million a year shared equally, no dependants: the figures the page opens with. Gabung Harta saves Rp 18.6 million.',
    qsSingle: 'Single income family',
    qsSingleTip: 'Husband earns Rp 300 million a year, wife earns nothing, two children. With no income of hers to combine, both ways cost the same.',
    qsDouble: 'Double income family',
    qsDoubleTip: 'Husband Rp 400 million a year, wife Rp 300 million, one child. Under Gabung her salary climbs its own bracket ladder, which saves Rp 33.6 million.',
    kpiSavingLabel: 'Tax savings (cheaper option)',
    kpiPisahLabel: 'Gabung Harta: total tax',
    kpiPisahTip: "The husband's SPT with PTKP K, plus the wife's salary taxed final by her employer with her own PTKP. The effective rate is the tax as a share of gross salary.",
    kpiGabungLabel: 'Pisah Harta (PH/MT): total tax',
    kpiGabungTip: 'Each spouse files their own tax return (SPT), but the tax is worked out on the combined net income and shared by net income.',
    kpiRateSub: (pct) => `A year, effective rate ${pct}`,
    noSignificantDiff: 'No significant difference',
    pisahWins: 'A year, with Gabung Harta',
    gabungWins: 'A year, with Pisah Harta',
    margFrom: 'from',
    /* The answer in one sentence, then the two totals and where the cheaper
       way switches. Neutral: neither scheme is the bad one. */
    verdictPisah: (amt) => `Gabung Harta saves <span class="v-num">${amt}</span> a year in tax.`,
    verdictGabung: (amt) => `Pisah Harta saves <span class="v-num">${amt}</span> a year in tax.`,
    verdictSame: 'Gabung Harta and Pisah Harta cost the same tax at these incomes.',
    verdictTotals: (p, pr, g, gr) => `Total tax a year: ${p} with Gabung Harta (effective rate ${pr}), ${g} with Pisah Harta (${gr}).`,
    verdictSwitch: (sal, below, above) => `At this split, ${below} is cheaper below a household salary of about ${sal} a year, and ${above} above it.`,
    verdictAlways: (who, lo, hi) => `At this split, ${who} costs the same or less at every household salary from ${lo} to ${hi} a year.`,
    optPisah: 'Gabung Harta',
    optGabung: 'Pisah Harta',
    chart1Title: 'Total tax a year, by household salary',
    chart1XTitle: 'Household gross salary (Rp/yr)',
    chart1YTitle: 'Total tax (Rp a year)',
    /* The export cluster every chart and table on the site carries: the label
       is a glyph, so the title attribute is what says what it does. */
    btnSvgTitle: 'Download this chart as SVG',
    btnPngTitle: 'Download this chart as PNG',
    btnCopyTitle: 'Copy PNG to clipboard',
    btnResetZoomTitle: 'Reset zoom',
    btnCsvTitle: 'Download this table as CSV',
    hoverBox1: 'Hover over the chart to inspect a salary point.',
    chart2Title: 'Tax difference (Pisah − Gabung)',
    chart2YTitle: 'Tax difference (Rp a year)',
    hoverBox2: 'Hover over the chart to inspect the difference.',
    legendPisah: 'Gabung Harta ({GABUNG})',
    legendGabung: 'Pisah Harta ({KI})',
    legendPisahWins: 'Gabung Harta cheaper (above zero)',
    legendGabungWins: 'Pisah Harta cheaper (below zero)',
    legendDiffFull: 'Difference, unbroken',
    salaryLabel: 'Household salary',
    pisahSavesPrefix: 'Gabung Harta saves',
    gabungSavesPrefix: 'Pisah Harta saves',
    summaryTitle: 'Summary at current salary, a year',
    crossoverTitle: 'Crossover analysis',
    tileGrosssalary: 'Gross salary',
    tileDeductions: 'Deductions (pengurang)',
    tileNetIncome: 'Net income (after deductions)',
    tileHusbandNet: "Husband's net income",
    tileWifeNet: "Wife's net income",
    tilePtkpHusband: 'PTKP husband (Gabung)',
    tilePtkpWife: 'PTKP wife (Gabung)',
    tileTotalPtkpPisah: 'Total PTKP (Gabung)',
    tilePtkpGabungCode: 'PTKP Pisah ({KI})',
    tileTopBracket: 'Max marginal bracket',
    tileTopBracketTip: 'The highest tax rate any of the income reaches, under Gabung or Pisah.',
    crossoverWith: "With the wife's share at",
    crossoverWifePct: '%:',
    crossoverWastedHtml: 'The husband earns nothing. Under Gabung Harta his PTKP goes unused, because her employer taxes her salary with her own PTKP. Pisah Harta sets every PTKP against the combined income, so <span class="gabung-val">Pisah Harta</span> is cheaper at this split.',
    crossoverNoWifeHtml: 'The wife earns nothing, so there is no income of hers to combine: both ways give the husband PTKP K and cost the same.',
    crossoverAdjust: "Move the wife's share to see where each way becomes cheaper.",
    crossoverPoint: (sal) => `Crossover point: about ${sal} a year of household salary.`,
    crossoverBelowHtml: "Below it, <span class=\"gabung-val\">Pisah Harta ({KI})</span> pays less, because the lower earner's unused PTKP is set against the other spouse's income.",
    crossoverAboveHtml: "Above it, <span class=\"pisah-val\">Gabung Harta ({GABUNG})</span> pays less, because the wife's salary climbs its own set of brackets.",
    crossoverBelowPisahHtml: 'Below it, <span class="pisah-val">Gabung Harta ({GABUNG})</span> pays less.',
    crossoverAboveGabungHtml: 'Above it, <span class="gabung-val">Pisah Harta ({KI})</span> pays less.',
    crossoverNoneFound: (lo, hi) => `No crossover between ${lo} and ${hi} a year.`,
    crossoverPisahBetterPre: 'At this split (',
    crossoverPisahBetterPost: "%), <span class=\"pisah-val\">Gabung Harta</span> costs the same or less at every salary. With the statutory PTKP both ways allow the same total, and Gabung Harta also taxes the wife's salary on its own set of brackets.",
    crossoverGabungBetterHtml: 'At this split, <span class="gabung-val">Pisah Harta</span> costs the same or less across the whole range. This happens when one spouse earns too little to use up their own PTKP.',
    crossoverSameHtml: 'At this split, both ways cost the same at every salary.',
    detailTitle: 'Detailed breakdown by salary',
    tableUnitNote: 'Rupiah a year.',
    tabComparison: 'Comparison',
    tabPisah: 'Gabung Harta detail',
    tabGabung: 'Pisah Harta detail',
    tblSalary: 'Household salary',
    tblTaxPayables: 'Tax payable',
    tblDifference: 'Difference (Pisah − Gabung)',
    tblWinner: 'Winner',
    tblEffRate: 'Effective rate',
    tblPtkpGabungCode: 'PTKP ({KI})',
    tblNetIncome: 'Net income',
    tblPTKP: 'PTKP',
    tblTaxableIncome: 'Taxable income (PKP)',
    tblHusband: 'Husband',
    tblWife: 'Wife',
    tblTotalTax: 'Total tax',
    tblPisah: 'Gabung',
    tblGabung: 'Pisah',
    tblProportional: 'Tax payable (proportional)',
    tblSame: '—',
    tblPisahWin: 'Gabung',
    tblGabungWin: 'Pisah',
    warnWife0: '⚠️ With 0% wife income there is no income of hers to combine, so Gabung Harta and Pisah Harta cost the same.',
    warnHusband0: "⚠️ With 100% wife income (0% husband), Gabung Harta leaves the husband's PTKP ({K}) unused, because her employer taxes her salary with her own PTKP. Pisah Harta uses it. (Her employer may apply PTKP K if she shows that her husband has no income; this tool assumes it does not.)",
    warnDeductExceed: '⚠️ Deductions (pengurang) exceed gross salary. Net income is set to Rp 0.',
    warnSpouseExceed: '⚠️ One spouse deduction exceeds that spouse gross salary. Net income for that spouse is set to Rp 0.',
    warnCapLead: '⚠️ Biaya jabatan is capped at 5% of gross salary, up to Rp 6,000,000 a year. Above the cap: ',
    warnCapOf: ', cap ',
    warnCapTail: '. The amount you entered is still applied in full.',
    warnCapH: 'Husband',
    warnCapW: 'Wife',
    assumesTitle: 'What this assumes',
  },
  id: {
    subtitle: 'Bandingkan PPh suami istri kalau Gabung Harta atau Pisah Harta (PH atau MT), lalu lihat mana yang lebih hemat.',
    tabInputs: 'Rumah tangga',
    tabAdvanced: 'PTKP & Lapisan Pajak',
    groupFamily: 'Keluarga',
    dependentsLabel: 'Tanggungan',
    dependentsTip: 'Anggota keluarga yang kamu tanggung, misalnya anak. Setiap tanggungan menambah PTKP, tetapi paling banyak hanya tiga yang dihitung.',
    dep0: 'Tanpa tanggungan',
    dep1: '1 tanggungan',
    dep2: '2 tanggungan',
    dep3: '3 tanggungan',
    groupIncome: 'Penghasilan',
    inputMethodLabel: 'Isi penghasilan sebagai',
    modeTotalBtn: 'Total dan porsi',
    modeSplitBtn: 'Per pasangan',
    unitPerYr: '/thn',
    totalSalaryLabel: 'Gaji kotor rumah tangga (suami dan istri)',
    wifeShareLabel: 'Porsi istri dari gaji tersebut',
    splitDerived: (h, w) => `Suami <b>${h}</b>, istri <b>${w}</b> per tahun.`,
    deductionLabel: 'Pengurang, suami dan istri',
    deductionTip: 'Pengurang seperti iuran pensiun, dikurangkan sebelum PTKP dan dibagi sesuai porsi penghasilan. Biaya jabatan punya tombol sendiri; kalau dimatikan, isi di sini.',
    husbandSalaryLabel: 'Gaji kotor suami',
    wifeSalaryLabel: 'Gaji kotor istri',
    combinedPrefix: 'Total',
    combinedSuffix: 'per tahun, porsi istri',
    husbandDeductionLabel: 'Pengurang suami',
    husbandDeductionTip: 'Pengurang seperti iuran pensiun yang hanya mengurangi penghasilan kotor suami, sebelum PTKP. Biaya jabatan punya tombol sendiri.',
    wifeDeductionLabel: 'Pengurang istri',
    wifeDeductionTip: 'Pengurang seperti iuran pensiun yang hanya mengurangi penghasilan kotor istri, sebelum PTKP. Biaya jabatan punya tombol sendiri.',
    bjLabel: 'Biaya jabatan, dihitung otomatis',
    bjTip: '5% dari gaji kotor tiap pasangan, paling banyak Rp 6.000.000 per tahun, dikurangkan sebelum PTKP, selain pengurang yang kamu isi di atas. Matikan kalau kamu ingin mengisi biaya jabatan sendiri.',
    ptkpSectionLabel: 'Penghasilan tidak kena pajak per tahun (PTKP)',
    ptkpTK0: 'Dasar, untuk tiap wajib pajak (TK/0)',
    ptkpK: 'Tambahan bila kawin (K)',
    ptkpI: 'Tambahan bila penghasilan istri digabung (I)',
    ptkpDep: 'Tambahan per tanggungan',
    ptkpComputedPrefix: 'PTKP rumah tangga ini di Gabung Harta:',
    ptkpHLabel: 'suami',
    ptkpWLabel: 'istri',
    ptkpGLabel: 'Pisah Harta (PH/MT):',
    bracketSectionLabel: 'Lapisan tarif PPh 21',
    bracketFrom: 'Dari (Rp)',
    bracketTo: 'Sampai (Rp)',
    bracketRate: 'Tarif (%)',
    bracketTip: 'Ubah setiap batas dan tarif. Kolom "Dari" terisi otomatis, dan hanya lapisan terakhir yang tanpa batas atas. Batas yang dinaikkan melewati lapisan berikutnya akan menghapus lapisan itu.',
    infoBoxHtml: '<strong>Gabung Harta ({GABUNG}):</strong> Suami melapor satu SPT untuk keluarga dengan PTKP {K}. Pajak atas gaji istri dari satu pemberi kerja dipotong dengan PTKP istri sendiri, {TK}, dan pajak itu final, jadi gaji istri dikenai lapisan tarifnya sendiri.<br><br><strong>Pisah Harta, PH atau MT ({KI}):</strong> Suami dan istri masing-masing melapor SPT, tetapi pajaknya dihitung dari penghasilan neto gabungan dengan PTKP {KI} (UU PPh Pasal 8 ayat 3), lalu dibagi sesuai penghasilan neto masing-masing. Seluruh penghasilan dikenai satu rangkaian lapisan tarif, dan biasanya ada kurang bayar saat melapor SPT.<br><br>Nama kedua cara ini mengikuti UU PPh Pasal 8, sehingga mungkin terasa terbalik: Pisah Harta menjumlahkan kedua penghasilan menjadi satu hitungan, sedangkan Gabung Harta mengenakan pajak atas gaji istri secara terpisah.',
    quickStartLabel: 'Quick Start',
    quickStartTip: 'Tiap tombol mengisi tab Rumah tangga dengan satu contoh, lalu mengatur ulang PTKP dan lapisan tarif ke aturan yang berlaku. Saat halaman dibuka, yang terisi adalah contoh Penghasilan setara.',
    qsEven: 'Penghasilan setara, tanpa anak',
    qsEvenTip: 'Rp 500 juta per tahun dibagi rata, tanpa tanggungan: contoh yang tampil saat halaman dibuka. Gabung Harta menghemat Rp 18,6 juta per tahun.',
    qsSingle: 'Keluarga satu penghasilan',
    qsSingleTip: 'Suami berpenghasilan Rp 300 juta per tahun, istri tidak berpenghasilan, dan mereka punya dua anak. Tidak ada penghasilan istri yang digabung, jadi kedua cara sama.',
    qsDouble: 'Keluarga dua penghasilan',
    qsDoubleTip: 'Suami Rp 400 juta per tahun, istri Rp 300 juta, satu anak. Di Gabung Harta, gaji istri dikenai lapisan tarifnya sendiri, sehingga Gabung Harta menghemat Rp 33,6 juta.',
    kpiSavingLabel: 'Penghematan pajak (cara yang lebih murah)',
    kpiPisahLabel: 'Gabung Harta: total pajak',
    kpiPisahTip: 'SPT suami dengan PTKP K, ditambah pajak final atas gaji istri, yang dipotong pemberi kerja dengan PTKP istri sendiri. Tarif efektif adalah pajak dibagi gaji kotor.',
    kpiGabungLabel: 'Pisah Harta (PH/MT): total pajak',
    kpiGabungTip: 'Suami dan istri masing-masing melapor SPT, tetapi pajaknya dihitung dari penghasilan neto gabungan lalu dibagi sesuai penghasilan neto.',
    kpiRateSub: (pct) => `Per tahun, tarif efektif ${pct}`,
    noSignificantDiff: 'Tidak ada perbedaan signifikan',
    pisahWins: 'Per tahun, kalau memilih Gabung Harta',
    gabungWins: 'Per tahun, kalau memilih Pisah Harta',
    margFrom: 'mulai',
    verdictPisah: (amt) => `Gabung Harta menghemat pajak <span class="v-num">${amt}</span> per tahun.`,
    verdictGabung: (amt) => `Pisah Harta menghemat pajak <span class="v-num">${amt}</span> per tahun.`,
    verdictSame: 'Gabung Harta dan Pisah Harta menghasilkan pajak yang sama pada penghasilan ini.',
    verdictTotals: (p, pr, g, gr) => `Total pajak per tahun: ${p} kalau memilih Gabung Harta (tarif efektif ${pr}), ${g} kalau memilih Pisah Harta (${gr}).`,
    verdictSwitch: (sal, below, above) => `Pada porsi istri yang kamu isi, ${below} lebih murah selama gaji rumah tangga di bawah sekitar ${sal} per tahun, sedangkan di atasnya ${above} yang lebih murah.`,
    verdictAlways: (who, lo, hi) => `Pada porsi ini, ${who} sama atau lebih murah di setiap gaji rumah tangga dari ${lo} sampai ${hi} per tahun.`,
    optPisah: 'Gabung Harta',
    optGabung: 'Pisah Harta',
    chart1Title: 'Total pajak per tahun, menurut gaji rumah tangga',
    chart1XTitle: 'Gaji kotor rumah tangga (Rp/thn)',
    chart1YTitle: 'Total pajak (Rp per tahun)',
    btnSvgTitle: 'Unduh grafik ini sebagai SVG',
    btnPngTitle: 'Unduh grafik ini sebagai PNG',
    btnCopyTitle: 'Salin PNG ke clipboard',
    btnResetZoomTitle: 'Reset zoom',
    btnCsvTitle: 'Unduh tabel ini sebagai CSV',
    hoverBox1: 'Arahkan kursor ke grafik untuk melihat detail gaji.',
    chart2Title: 'Selisih pajak (Pisah − Gabung)',
    chart2YTitle: 'Selisih pajak (Rp per tahun)',
    hoverBox2: 'Arahkan kursor ke grafik untuk melihat selisihnya.',
    legendPisah: 'Gabung Harta ({GABUNG})',
    legendGabung: 'Pisah Harta ({KI})',
    legendPisahWins: 'Gabung Harta lebih murah (di atas nol)',
    legendGabungWins: 'Pisah Harta lebih murah (di bawah nol)',
    legendDiffFull: 'Selisih, garis penuh',
    salaryLabel: 'Gaji rumah tangga',
    pisahSavesPrefix: 'Gabung Harta menghemat',
    gabungSavesPrefix: 'Pisah Harta menghemat',
    summaryTitle: 'Ringkasan pada gaji saat ini, per tahun',
    crossoverTitle: 'Analisis breakeven',
    tileGrosssalary: 'Gaji kotor',
    tileDeductions: 'Pengurang',
    tileNetIncome: 'Penghasilan neto (setelah pengurang)',
    tileHusbandNet: 'Penghasilan neto suami',
    tileWifeNet: 'Penghasilan neto istri',
    tilePtkpHusband: 'PTKP suami (Gabung)',
    tilePtkpWife: 'PTKP istri (Gabung)',
    tileTotalPtkpPisah: 'Total PTKP (Gabung)',
    tilePtkpGabungCode: 'PTKP Pisah ({KI})',
    tileTopBracket: 'Tarif marginal tertinggi',
    tileTopBracketTip: 'Tarif pajak tertinggi yang dicapai penghasilan, baik di Gabung maupun di Pisah.',
    crossoverWith: 'Kalau porsi istri',
    crossoverWifePct: '%:',
    crossoverWastedHtml: 'Suami tidak berpenghasilan. Kalau memilih Gabung Harta, PTKP suami terbuang, karena pemberi kerja memotong gaji istri dengan PTKP istri sendiri, sedangkan Pisah Harta memakai semua PTKP untuk penghasilan gabungan, sehingga <span class="gabung-val">Pisah Harta</span> lebih murah pada porsi ini.',
    crossoverNoWifeHtml: 'Istri tidak berpenghasilan, jadi tidak ada penghasilan istri yang digabung: kedua cara memberi suami PTKP K dan hasilnya sama.',
    crossoverAdjust: 'Geser porsi istri untuk melihat kapan masing-masing cara jadi lebih murah.',
    crossoverPoint: (sal) => `<em>Breakeven</em> ada di gaji rumah tangga sekitar ${sal} per tahun.`,
    crossoverBelowHtml: 'Di bawahnya, pajak <span class="gabung-val">Pisah Harta ({KI})</span> lebih kecil, karena PTKP pasangan berpenghasilan kecil yang tidak terpakai ikut mengurangi penghasilan kena pajak pasangannya.',
    crossoverAboveHtml: 'Di atasnya, pajak <span class="pisah-val">Gabung Harta ({GABUNG})</span> lebih kecil, karena gaji istri dikenai lapisan tarifnya sendiri.',
    crossoverBelowPisahHtml: 'Di bawahnya, pajak <span class="pisah-val">Gabung Harta ({GABUNG})</span> lebih kecil.',
    crossoverAboveGabungHtml: 'Di atasnya, pajak <span class="gabung-val">Pisah Harta ({KI})</span> lebih kecil.',
    crossoverNoneFound: (lo, hi) => `Tidak ada breakeven antara ${lo} dan ${hi} per tahun.`,
    crossoverPisahBetterPre: 'Pada porsi ini (',
    crossoverPisahBetterPost: '%), <span class="pisah-val">Gabung Harta</span> sama atau lebih murah di setiap gaji. Kalau PTKP mengikuti ketentuan, total PTKP kedua cara sama besar, dan di Gabung Harta gaji istri dikenai lapisan tarif dari awal.',
    crossoverGabungBetterHtml: 'Pada porsi ini, <span class="gabung-val">Pisah Harta</span> sama atau lebih murah di seluruh rentang. Ini terjadi bila salah satu pasangan berpenghasilan terlalu kecil untuk menghabiskan PTKP-nya sendiri.',
    crossoverSameHtml: 'Pada porsi ini, kedua cara sama di setiap gaji.',
    detailTitle: 'Rincian per gaji',
    tableUnitNote: 'Rupiah per tahun.',
    tabComparison: 'Perbandingan',
    tabPisah: 'Detail Gabung Harta',
    tabGabung: 'Detail Pisah Harta',
    tblSalary: 'Gaji rumah tangga',
    tblTaxPayables: 'Pajak terutang',
    tblDifference: 'Selisih (Pisah − Gabung)',
    tblWinner: 'Lebih hemat',
    tblEffRate: 'Tarif efektif',
    tblPtkpGabungCode: 'PTKP ({KI})',
    tblNetIncome: 'Penghasilan neto',
    tblPTKP: 'PTKP',
    tblTaxableIncome: 'Penghasilan kena pajak (PKP)',
    tblHusband: 'Suami',
    tblWife: 'Istri',
    tblTotalTax: 'Total pajak',
    tblPisah: 'Gabung',
    tblGabung: 'Pisah',
    tblProportional: 'Pajak terutang (proporsional)',
    tblSame: 'Sama',
    tblPisahWin: 'Gabung',
    tblGabungWin: 'Pisah',
    warnWife0: '⚠️ Kalau porsi istri 0%, tidak ada penghasilan istri yang digabung, jadi Gabung Harta dan Pisah Harta sama.',
    warnHusband0: '⚠️ Kalau porsi istri 100% (suami 0%) dan kamu memilih Gabung Harta, PTKP suami ({K}) terbuang, karena pemberi kerja memotong gaji istri dengan PTKP istri sendiri, sedangkan Pisah Harta justru memakai PTKP itu. (Pemberi kerja bisa memakai PTKP K kalau istri menunjukkan bahwa suaminya tidak berpenghasilan, tetapi hitungan di tool ini berasumsi istri tidak menunjukkannya.)',
    warnDeductExceed: '⚠️ Pengurang melebihi gaji kotor, jadi penghasilan neto dihitung Rp 0.',
    warnSpouseExceed: '⚠️ Pengurang salah satu pasangan melebihi gaji kotornya, jadi penghasilan neto pasangan itu dihitung Rp 0.',
    warnCapLead: '⚠️ Biaya jabatan dibatasi 5% dari gaji kotor, paling banyak Rp 6 juta per tahun. Di atas batas: ',
    warnCapOf: ', batas ',
    warnCapTail: '. Angka yang kamu isi tetap dipakai sepenuhnya.',
    warnCapH: 'Suami',
    warnCapW: 'Istri',
    assumesTitle: 'Asumsi yang dipakai',
  }
};

let lang = (window.DEFAULT_LANG === 'id') ? 'id' : 'en';
function T(key){ return LANG[lang][key] || LANG['en'][key] || key; }

/* A PTKP status code is only half a code without the dependant count on the
   end, so every string that names one is written with a placeholder and filled
   in here. Under Gabung Harta the wife's employer withholds on her salary as
   TK/0, her own PTKP with no married or dependant additions, so {TK} carries
   no count of its own.
   Keep these in step with the codes SharedAbbr defines for this tool. */
const PTKP_CODES = {
  '{TK}':    () => 'TK/0',
  '{K}':     () => 'K/' + S.dependents,
  '{KI}':    () => 'K/I/' + S.dependents,
  '{GABUNG}': () => 'K/' + S.dependents + ' + TK/0'
};
function TF(key){
  return T(key).replace(/\{(TK|KI|K|GABUNG)\}/g, m => PTKP_CODES[m]());
}

/* The info box names the codes, so it is rebuilt whenever the count changes,
   not only when the language does. */
function renderInfoBox(){
  const box = $('infoBoxContent');
  if (box) box.innerHTML = TF('infoBoxHtml');
}

function applyLang() {
  // Static text nodes
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.dataset.i18n;
    const val = LANG[lang][key];
    if (val !== undefined) el.textContent = val;
  });
  // Select options
  document.querySelectorAll('[data-i18n-opt]').forEach(el => {
    const key = el.dataset.i18nOpt;
    const val = LANG[lang][key];
    if (val !== undefined) el.textContent = val;
  });
  // Tooltip text
  document.querySelectorAll('[data-i18n-tip]').forEach(el => {
    const key = el.dataset.i18nTip;
    const val = LANG[lang][key];
    if (val !== undefined) el.setAttribute('data-tip', val);
  });
  // Native title attributes — the export buttons are glyphs, so this is the
  // only place they say what they do.
  document.querySelectorAll('[data-i18n-title]').forEach(el => {
    const key = el.dataset.i18nTitle;
    const val = LANG[lang][key];
    if (val !== undefined) el.setAttribute('title', val);
  });
  // Info box (HTML)
  renderInfoBox();
  // Bracket column headers
  $('bracketColFrom').textContent = T('bracketFrom');
  $('bracketColTo').textContent = T('bracketTo');
  $('bracketColRate').textContent = T('bracketRate');
}

/* ── Formatters ── */
/* Short amounts use the magnitude words of the page's language. In
   Indonesian "M" is miliar (a billion), so a million is "jt" (juta) there:
   Rp 46.1M on the Indonesian page would read a thousand times too big. */
const MAG = {
  en: { T: 'T', B: 'B', M: 'M', K: 'K' },
  id: { T: ' T', B: ' M', M: ' jt', K: ' rb' }
};
/* Figures are written in the page's own format (1,234.5 on the English page, 1.234,5 on the
   Indonesian one: SharedNum, shared-id.js); what is stored stays English. Where a sentence
   carries an amount, the Indonesian page writes it with the words (Rp 18,6 juta, Rp 1,5 miliar):
   idr(v, 'words'). Cards, tiles, tables and chart ticks keep the short forms (jt, M). The English
   page writes both the same way. */
const MAG_WORDS = { en: MAG.en, id: { T: ' triliun', B: ' miliar', M: ' juta', K: ' ribu' } };
const loc = x => SharedNum.show(String(x));
const fmt = {
  idr(v, compact=false){
    const n=Number(v||0);const abs=Math.abs(n);const sign=n<0?'−':'';
    const words=compact==='words';
    const m=(words?MAG_WORDS:MAG)[lang]||MAG.en;
    // In words the Indonesian page drops a trailing zero (Rp 1,5 miliar, not 1,50).
    // Round half up in decimal: 33.55.toFixed(1) is "33.5" because 33.55 is stored as 33.5499…
    const f=(x,d)=>{ const t=Number(Math.round(Number(x+'e'+d))+'e-'+d).toFixed(d); return loc(words&&lang==='id'?String(+t):t); };
    if(compact&&abs>=1e12) return sign+'Rp '+f(abs/1e12,2)+m.T;
    if(compact&&abs>=1e9) return sign+'Rp '+f(abs/1e9,2)+m.B;
    if(compact&&abs>=1e6) return sign+'Rp '+f(abs/1e6,1)+m.M;
    if(compact&&abs>=1e3) return sign+'Rp '+f(abs/1e3,0)+m.K;
    return sign+'Rp '+loc(Math.abs(n).toLocaleString('en-US',{maximumFractionDigits:0}));
  },
  full(v){ return 'Rp '+loc(Math.round(Math.max(0,Number(v)||0)).toLocaleString('en-US')); },
  pct(v,d=2){const n=Number(v||0);const p=Math.abs(n)<=1?n*100:n;return loc(p.toFixed(d))+'%';},
  num(v,d=0){return loc(Number(v||0).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d}));},
  salaryLabel(mio, words){
    const m=(words?MAG_WORDS:MAG)[lang]||MAG.en;
    if(mio>=1000) return 'Rp '+loc((mio/1000).toFixed(mio%1000===0?0:1))+m.B;
    return 'Rp '+fmt.num(mio)+m.M;
  }
};
// A whole number written into a field: the field's own format on this page (SharedNum.write takes the English form).
const putNum = (el, n) => SharedNum.write(el, Number(n).toLocaleString('en-US'));

/* ── Tax constants ── */
const PTKP_BASE_DEFAULT    = 54000000;
const PTKP_MARRIED_DEFAULT = 4500000;
const PTKP_SPOUSE_DEFAULT  = 54000000;
const PTKP_DEPENDENT_DEFAULT = 4500000;

const BRACKETS_DEFAULT = [
  { from:0,         to: 60000000,    rate: 0.05 },
  { from:60000001,  to: 250000000,   rate: 0.15 },
  { from:250000001, to: 500000000,   rate: 0.25 },
  { from:500000001, to: 5000000000,  rate: 0.30 },
  { from:5000000001,to: null,        rate: 0.35 },
];

/* UU PPh Pasal 17 ayat (4): penghasilan kena pajak (PKP) is rounded DOWN to whole
   thousands of rupiah before the rates apply. The proportional income split leaves
   some PKP values a hair under a whole thousand in binary floating point
   (6,899,999.999999993 is arithmetically 6,900,000), so absorb that artefact first
   or the floor would silently cost the taxpayer a full Rp 1,000 of PKP. */
function floorPkp(pkp) {
  if (!(pkp > 0)) return 0;
  return Math.floor((pkp + 1e-6) / 1000) * 1000;
}

function calcTaxProgressive(income) {
  if (income <= 0) return 0;
  let tax = 0;
  let remaining = income;
  let prev = 0;
  for (const b of S.brackets) {
    const top = b.to !== null ? b.to : Infinity;
    // Guard against a mis-ordered ladder (a bracket whose upper bound sits below
    // the previous one): a negative width would otherwise subtract tax.
    const width = Math.max(0, top - prev);
    const chunk = Math.min(remaining, width);
    tax += chunk * b.rate;
    remaining -= chunk;
    prev = top;
    if (remaining <= 0) break;
  }
  return tax;
}

function marginalBracket(income) {
  if (income <= 0) return S.brackets[0];
  for (let i = S.brackets.length - 1; i >= 0; i--) {
    // "from" is the first rupiah taxed at this rate, so it belongs to the bracket.
    if (income >= S.brackets[i].from) return S.brackets[i];
  }
  return S.brackets[0];
}

/* Keep the ladder monotonic and honest: every "From" follows the previous
   bracket's "To", only the last bracket is open-ended, and any bracket a bound
   has swallowed is removed. The editor can then never show a band that the tax
   engine does not apply. */
function normalizeBrackets() {
  const n = S.brackets.length;
  const kept = [];
  let prevTop = -1;
  S.brackets.forEach((b, i) => {
    let top;
    if (i === n - 1) {
      b.to = null;              // last bracket always runs to ∞
      top = Infinity;
    } else {
      if (!Number.isFinite(b.to)) b.to = 0;   // a blank/invalid mid bound collapses
      top = b.to;
      if (top <= prevTop) return;             // swallowed by an earlier bracket
    }
    b.from = Math.max(0, prevTop + 1);
    kept.push(b);
    prevTop = top;
  });
  S.brackets = kept;
}

/* Biaya jabatan: 5% of an employee's gross salary, at most Rp 6,000,000 a year
   (PMK 250/PMK.03/2008), taken off before PTKP. With the switch on it is
   worked out for each spouse from their own gross, on top of whatever is
   typed as deductions; off, the deduction fields carry it, as they did before
   the switch existed (a cache, file or link from then opens with it off, see
   migrateBiayaJabatan). */
const BIAYA_JABATAN_RATE = 0.05;
const BIAYA_JABATAN_MAX  = 6000000;
function biayaJabatanCap(gross){ return Math.min(Math.max(0,gross)*BIAYA_JABATAN_RATE, BIAYA_JABATAN_MAX); }
function biayaJabatanOf(gross){ return S.biayaJabatan ? biayaJabatanCap(gross) : 0; }

const DEFAULTS = {
  dependents: 0,
  splitPct: 50,
  totalSalary: 500000000,
  deduction: 0,
  husbandDeduction: 0,
  wifeDeduction: 0,
  biayaJabatan: true,
  inputMode: 'total',
  husbandSalary: 250000000,
  wifeSalary: 250000000,
  ptkpBase: PTKP_BASE_DEFAULT,
  ptkpMarried: PTKP_MARRIED_DEFAULT,
  ptkpSpouse: PTKP_SPOUSE_DEFAULT,
  ptkpDependent: PTKP_DEPENDENT_DEFAULT,
  brackets: JSON.parse(JSON.stringify(BRACKETS_DEFAULT)),
};

let S = JSON.parse(JSON.stringify(DEFAULTS));

const els = {
  dependents: $('dependents'),
  splitPct: $('splitPct'),
  totalSalaryInput: $('totalSalaryInput'),
  husbandSalaryInput: $('husbandSalaryInput'),
  wifeSalaryInput: $('wifeSalaryInput'),
  deductionInput: $('deductionInput'),
  husbandDeductionInput: $('husbandDeductionInput'),
  wifeDeductionInput: $('wifeDeductionInput'),
  biayaJabatan: $('biayaJabatan'),
  chart1PngBtn: $('chart1PngBtn'),
  chart1CopyPngBtn: $('chart1CopyPngBtn'),
  chart1SvgBtn: $('chart1SvgBtn'),
  chart2PngBtn: $('chart2PngBtn'),
  chart2CopyPngBtn: $('chart2CopyPngBtn'),
  chart2SvgBtn: $('chart2SvgBtn'),
  downloadBtn: $('downloadBtn'),
  bracketsContainer: $('bracketsContainer'),
  ptkpBase: $('ptkpBase'),
  ptkpMarried: $('ptkpMarried'),
  ptkpSpouse: $('ptkpSpouse'),
  ptkpDependent: $('ptkpDependent'),
};

let latestRows = [];
let activeTab = 'comparison';
let chartInstance = null;
let chartInstance2 = null;
let persist = null; // mini cache handle (assigned at init)

function cssVar(name){return getComputedStyle(document.body).getPropertyValue(name).trim();}

// A typed 0 is a deliberate override, not "no input", so only an empty or
// unparseable field falls back to the statutory default.
function readPtkpField(el, dflt){
  const n = parseInt(String(el.value).replace(/[^0-9]/g,''), 10);
  return Number.isFinite(n) ? n : dflt;
}

function readInputs(){
  S.dependents = parseInt(els.dependents.value)||0;
  S.biayaJabatan = !!els.biayaJabatan.checked;
  S.ptkpBase      = readPtkpField(els.ptkpBase, PTKP_BASE_DEFAULT);
  S.ptkpMarried   = readPtkpField(els.ptkpMarried, PTKP_MARRIED_DEFAULT);
  S.ptkpSpouse    = readPtkpField(els.ptkpSpouse, PTKP_SPOUSE_DEFAULT);
  S.ptkpDependent = readPtkpField(els.ptkpDependent, PTKP_DEPENDENT_DEFAULT);

  if (S.inputMode === 'individual') {
    S.husbandSalary = Math.max(0, SharedFmt.parseFormatted(els.husbandSalaryInput.value));
    S.wifeSalary = Math.max(0, SharedFmt.parseFormatted(els.wifeSalaryInput.value));
    S.husbandDeduction = Math.max(0, SharedFmt.parseFormatted(els.husbandDeductionInput.value));
    S.wifeDeduction = Math.max(0, SharedFmt.parseFormatted(els.wifeDeductionInput.value));
    S.totalSalary = S.husbandSalary + S.wifeSalary;
    S.deduction = S.husbandDeduction + S.wifeDeduction;
    // Exact share, not rounded to a whole percent: the sweep, charts, table and
    // CSV all derive their grosses from this.
    S.splitPct = S.totalSalary > 0 ? (S.wifeSalary / S.totalSalary) * 100 : 50;
    $('combinedLabel').textContent = 'Rp ' + loc(S.totalSalary.toLocaleString('en-US'));
    $('splitDerivedLabel').textContent = loc(S.totalSalary > 0 ? (S.wifeSalary/S.totalSalary*100).toFixed(1) : '50.0') + '%';
  } else {
    S.splitPct = Math.max(0,Math.min(100,parseFloat(els.splitPct.value)||0));
    S.totalSalary = Math.max(0, SharedFmt.parseFormatted(els.totalSalaryInput.value));
    S.husbandDeduction = 0;
    S.wifeDeduction = 0;
    S.deduction = Math.max(0, SharedFmt.parseFormatted(els.deductionInput.value));
  }
}

// The split can now be fractional (Husband + Wife mode), so show at most one
// decimal and drop a trailing ".0".
function splitPctLabel(){
  const r = Math.round(S.splitPct * 10) / 10;
  return Number.isInteger(r) ? String(r) : loc(r.toFixed(1));
}

function refreshSliderLabels(){
  const sv=$('splitValue');
  if(sv) sv.textContent = splitPctLabel() + '%';
  // What the share means in rupiah, so a reader never has to multiply.
  const d=$('splitDerived');
  if(d){
    const w=S.totalSalary*S.splitPct/100;
    d.innerHTML=T('splitDerived')(fmt.full(S.totalSalary-w), fmt.full(w));
  }
}

function computeModel() {
  const dep = S.dependents;
  // In "Husband + Wife" mode the share comes straight from the typed salaries so
  // the sweep models the same household as the KPI.
  const wifePct = (S.inputMode === 'individual' && S.totalSalary > 0)
    ? S.wifeSalary / S.totalSalary
    : S.splitPct / 100;
  const husbandPct = 1 - wifePct;

  // _pisah is the separate-ladder sum and Gabung the combined one: see the
  // note above LANG for why the words on screen are the other way round.
  const ptkpHusband_pisah = S.ptkpBase + S.ptkpMarried + dep * S.ptkpDependent;
  const ptkpWife_pisah    = S.ptkpBase;
  // The I addition is for a wife whose income is combined with her husband's,
  // so a wife with no net income adds nothing: both ways then give K/n.
  const ptkpCombined = wifeNet => ptkpHusband_pisah + (wifeNet > 0 ? S.ptkpSpouse : 0);
  const ptkpGabung        = S.ptkpBase + S.ptkpMarried + S.ptkpSpouse + dep * S.ptkpDependent;

  if($('ptkpHDisplay')) $('ptkpHDisplay').textContent = fmt.idr(ptkpHusband_pisah,true);
  if($('ptkpWDisplay')) $('ptkpWDisplay').textContent = fmt.idr(ptkpWife_pisah,true);
  if($('ptkpGDisplay')) $('ptkpGDisplay').textContent = fmt.idr(ptkpGabung,true);
  renderInfoBox();

  // A deduction is a fixed rupiah amount, so it stays fixed across the salary
  // sweep instead of being re-applied as a percentage of gross. In total mode the
  // combined figure is split by each spouse's income share.
  const husbandDeductionAmt = S.inputMode === 'individual' ? S.husbandDeduction : S.deduction * husbandPct;
  const wifeDeductionAmt    = S.inputMode === 'individual' ? S.wifeDeduction    : S.deduction * wifePct;

  const rows = [];
  const salaries = [];
  for(let s=100;s<=1000;s+=20) salaries.push(s);
  for(let s=1100;s<=5000;s+=100) salaries.push(s);

  for (const salMio of salaries) {
    const totalGross = salMio * 1e6;
    const wifeGross = totalGross * wifePct;
    const husbandGross = totalGross * husbandPct;
    // Only the part of a deduction that fits inside that spouse's gross applies.
    // Biaya jabatan is a share of gross, so it is worked out at every salary.
    const husbandDeduction = Math.min(husbandGross, biayaJabatanOf(husbandGross) + husbandDeductionAmt);
    const wifeDeduction = Math.min(wifeGross, biayaJabatanOf(wifeGross) + wifeDeductionAmt);
    const totalDeduction = husbandDeduction + wifeDeduction;
    const husbandNet = husbandGross - husbandDeduction;
    const wifeNet = wifeGross - wifeDeduction;
    const netIncome = husbandNet + wifeNet;

    const taxableH_p = floorPkp(husbandNet - ptkpHusband_pisah);
    const taxableW_p = floorPkp(wifeNet - ptkpWife_pisah);
    const taxH_p = calcTaxProgressive(taxableH_p);
    const taxW_p = calcTaxProgressive(taxableW_p);
    const totalTax_p = taxH_p + taxW_p;

    const rowPtkpGabung = ptkpCombined(wifeNet);
    const taxableG = floorPkp(netIncome - rowPtkpGabung);
    const totalTax_g = calcTaxProgressive(taxableG);
    const taxH_g = netIncome > 0 ? totalTax_g * (husbandNet / netIncome) : 0;
    const taxW_g = netIncome > 0 ? totalTax_g * (wifeNet / netIncome) : 0;

    const diff = totalTax_g - totalTax_p;

    rows.push({
      salary: salMio, totalGross, totalDeduction, netIncome,
      pisahTax: totalTax_p, gabungTax: totalTax_g, diff,
      pisahRate: totalGross > 0 ? totalTax_p / totalGross : 0,
      gabungRate: totalGross > 0 ? totalTax_g / totalGross : 0,
      husbandGross, wifeGross,
      husbandNet, wifeNet,
      ptkpH: ptkpHusband_pisah, ptkpW: ptkpWife_pisah,
      taxableH: taxableH_p, taxableW: taxableW_p,
      taxH: taxH_p, taxW: taxW_p,
      ptkpGabung: rowPtkpGabung, taxableGabung: taxableG,
      taxH_g, taxW_g,
    });
  }

  // The first salary where the cheaper way changes. A difference under
  // Rp 1,000 counts as "the same", as on the cards and in the table, so a run
  // of equal rows between the two sides no longer hides the switch (at an
  // uneven split Gabung can be cheaper, then equal while both spouses sit in
  // the 5% bracket, then dearer: the old adjacent-sign test missed that).
  let crossover = null;
  let lastSide = null;
  for (const r of rows) {
    if (Math.abs(r.diff) < 1000) continue;
    if (lastSide && (lastSide.diff < 0) !== (r.diff < 0)) {
      crossover = lastSide.salary + (r.salary - lastSide.salary) * Math.abs(lastSide.diff) / (Math.abs(lastSide.diff) + Math.abs(r.diff));
      break;
    }
    lastSide = r;
  }

  // In "Husband + Wife" mode tax the exact salaries the user typed.
  const currentHusbandGross = S.inputMode === 'individual' ? S.husbandSalary : S.totalSalary * husbandPct;
  const currentWifeGross    = S.inputMode === 'individual' ? S.wifeSalary    : S.totalSalary * wifePct;
  // Report the deduction actually applied, so Gross − Deductions = Net Income
  // even when one spouse's deduction is larger than their gross.
  const currentHusbandBJ = biayaJabatanOf(currentHusbandGross);
  const currentWifeBJ = biayaJabatanOf(currentWifeGross);
  const currentHusbandDeduction = Math.min(currentHusbandGross, currentHusbandBJ + husbandDeductionAmt);
  const currentWifeDeduction = Math.min(currentWifeGross, currentWifeBJ + wifeDeductionAmt);
  const curHusbandNet = currentHusbandGross - currentHusbandDeduction;
  const curWifeNet = currentWifeGross - currentWifeDeduction;
  const currentNet = curHusbandNet + curWifeNet;

  const curTxH_p = floorPkp(curHusbandNet - ptkpHusband_pisah);
  const curTxW_p = floorPkp(curWifeNet - ptkpWife_pisah);
  const curTaxH_p = calcTaxProgressive(curTxH_p);
  const curTaxW_p = calcTaxProgressive(curTxW_p);
  const curTaxP = curTaxH_p + curTaxW_p;

  const curPtkpGabung = ptkpCombined(curWifeNet);
  const curTxG = floorPkp(currentNet - curPtkpGabung);
  const curTaxG = calcTaxProgressive(curTxG);

  const maxTaxableForMarginal = Math.max(curTxH_p, curTxW_p, curTxG);
  const marginal = marginalBracket(maxTaxableForMarginal);

  const current = {
    totalGross: S.totalSalary,
    totalDeduction: currentHusbandDeduction + currentWifeDeduction,
    netIncome: currentNet,
    pisahTax: curTaxP, gabungTax: curTaxG, diff: curTaxG - curTaxP,
    pisahRate: S.totalSalary > 0 ? curTaxP / S.totalSalary : 0,
    gabungRate: S.totalSalary > 0 ? curTaxG / S.totalSalary : 0,
    husbandGross: currentHusbandGross, wifeGross: currentWifeGross,
    husbandBJ: currentHusbandBJ, wifeBJ: currentWifeBJ,
    husbandNet: curHusbandNet, wifeNet: curWifeNet,
    ptkpH: ptkpHusband_pisah, ptkpW: ptkpWife_pisah, ptkpGabung: curPtkpGabung,
    taxableH: curTxH_p, taxableW: curTxW_p, taxableGabung: curTxG,
    marginalRate: marginal.rate,
    marginalBracketFrom: marginal.from,
  };

  return { rows, summary: { current, crossover, ptkpH: ptkpHusband_pisah, ptkpW: ptkpWife_pisah, ptkpGabung: curPtkpGabung } };
}

/* ── Charts ── */
/* Each entry carries the mark its series is drawn with — a solid line for the
   two tax curves, the dashed grey rule for the unbroken difference — so the
   key reads as the chart looks. */
function buildLegend(id, series){
  const el=$(id);el.innerHTML='';
  series.forEach(s=>{
    const item=document.createElement('div');item.className='legend-item';
    SharedLegend.attach(item, s.spec || {color:cssVar(s.colorVar), width:2.5}, s.label);
    el.appendChild(item);
  });
}

function renderMainChart(rows){
  const series=[
    {key:'pisahTax',colorVar:'--line-a',label:TF('legendPisah')},
    {key:'gabungTax',colorVar:'--gold',label:TF('legendGabung')},
  ];
  buildLegend('chartLegend',series);
  const labels=rows.map(r=>r.salary);
  const datasets=series.map(s=>({
    label:s.label,data:rows.map(r=>r[s.key]??0),
    borderColor:cssVar(s.colorVar),backgroundColor:cssVar(s.colorVar)+'22',
    borderWidth:2.5,pointRadius:0,pointHoverRadius:5,tension:0.3,fill:false,
  }));
  const gridColor=cssVar('--chart-grid'),mutedColor=cssVar('--chart-text'),textColor=cssVar('--text');
  const config={
    type:'line',data:{labels,datasets},
    options:{
      responsive:true,maintainAspectRatio:false,animation:{duration:300},
      interaction:{mode:'index',intersect:false},
      plugins:{
        legend:{display:false},
        tooltip:SharedChartTip.options({
          callbacks:{
            title:ctx=>T('salaryLabel')+' '+fmt.salaryLabel(ctx[0].label),
            label:ctx=>'  '+ctx.dataset.label.split('(')[0].trim()+': '+fmt.idr(ctx.parsed.y,true),
          },
          backgroundColor:cssVar('--panel-raised'),titleColor:textColor,bodyColor:mutedColor,borderColor:gridColor,borderWidth:1,padding:10,
          onAfterBody:(items)=>{
            if(!items.length)return;
            const parts=items.map(i=>i.dataset.label.split('(')[0].trim()+': '+fmt.idr(i.parsed.y,true)).join('  |  ');
            $('hoverBox').textContent=T('salaryLabel')+' '+fmt.salaryLabel(items[0].label)+' · '+parts;
          }
        }),
        /* The shared gesture block: a pan cannot leave the swept salary range,
           and the pinch has a floor, so the chart can never be zoomed past the
           data it holds (SharedZoom, shared.js). */
        zoom:SharedZoom.options({min:0,max:labels.length-1,points:labels.length}),
        // ...and the y axis follows the x window, so a zoom into the lower
        // salaries shows the gap between the two lines there rather than a
        // flat pair of lines under a scale built for the top of the range.
        sharedYFit:{auto:{axes:['y'],includeZero:true}},
      },
      scales:{
        x:{ticks:{color:mutedColor,maxTicksLimit:12,font:{size:11},callback:(v,i)=>fmt.salaryLabel(labels[i])},grid:{color:gridColor},title:{display:true,text:T('chart1XTitle'),color:mutedColor}},
        y:{ticks:{color:mutedColor,font:{size:11},callback:v=>fmt.idr(v,true)},grid:{color:gridColor},title:{display:true,text:T('chart1YTitle'),color:mutedColor}},
      }
    }
  };
  if(chartInstance){
    // New data means a new view: a window left by a pan or a pinch is dropped.
    SharedZoom.resetView(chartInstance);
    chartInstance.data.labels=labels;chartInstance.data.datasets=datasets;
    chartInstance.options.scales.x.ticks.color=mutedColor;chartInstance.options.scales.x.grid.color=gridColor;
    chartInstance.options.scales.x.title.text=T('chart1XTitle');
    chartInstance.options.scales.y.ticks.color=mutedColor;chartInstance.options.scales.y.grid.color=gridColor;
    chartInstance.options.scales.y.title.text=T('chart1YTitle');
    // The limits travel with the data: a different salary range means a
    // different extent to pan across.
    chartInstance.options.plugins.zoom=config.options.plugins.zoom;
    chartInstance.update('none');
  } else {
    chartInstance=new Chart($('chartCanvas'),{...config,plugins:[SharedZoom.plugin]});
  }
}

function renderDiffChart(rows){
  buildLegend('chartLegend2',[
    {colorVar:'--line-a',label:T('legendPisahWins')},
    {colorVar:'--gold',label:T('legendGabungWins')},
    // The faint dashed line that runs through both halves was never in the key.
    {label:T('legendDiffFull'), spec:{color:cssVar('--muted')+'44', width:1, dash:[4,4]}},
  ]);
  const labels=rows.map(r=>r.salary);
  const diffData=rows.map(r=>r.diff);
  const gridColor=cssVar('--chart-grid'),mutedColor=cssVar('--chart-text'),textColor=cssVar('--text');
  const config={
    type:'line',
    data:{labels,datasets:[
      {label:T('legendPisahWins'),data:diffData.map(d=>d>=0?d:null),borderColor:cssVar('--line-a'),backgroundColor:cssVar('--line-a')+'22',borderWidth:2.5,pointRadius:0,pointHoverRadius:5,tension:0.3,fill:false,spanGaps:false},
      {label:T('legendGabungWins'),data:diffData.map(d=>d<0?d:null),borderColor:cssVar('--gold'),backgroundColor:cssVar('--gold')+'22',borderWidth:2.5,pointRadius:0,pointHoverRadius:5,tension:0.3,fill:false,spanGaps:false},
      {label:'Full line',data:diffData,borderColor:cssVar('--muted')+'44',borderWidth:1,pointRadius:0,tension:0.3,fill:false,borderDash:[4,4]},
    ]},
    options:{
      responsive:true,maintainAspectRatio:false,animation:{duration:300},
      interaction:{mode:'index',intersect:false},
      plugins:{
        legend:{display:false},
        tooltip:SharedChartTip.options({
          callbacks:{
            title:ctx=>T('salaryLabel')+' '+fmt.salaryLabel(ctx[0].label),
            label:ctx=>{
              if(ctx.datasetIndex===2)return null;
              const v=ctx.parsed.y;if(v==null)return null;
              return v>=0?'  '+T('pisahSavesPrefix')+' '+fmt.idr(v,true):'  '+T('gabungSavesPrefix')+' '+fmt.idr(-v,true);
            },
          },
          filter:item=>item.datasetIndex<2&&item.parsed.y!=null,
          backgroundColor:cssVar('--panel-raised'),titleColor:textColor,bodyColor:mutedColor,borderColor:gridColor,borderWidth:1,padding:10,
          onAfterBody:(items)=>{
            if(!items.length)return;
            const v=rows[items[0].dataIndex]?.diff||0;
            $('hoverBox2').textContent=T('salaryLabel')+' '+fmt.salaryLabel(items[0].label)+' · '+(v>=0?T('pisahSavesPrefix')+' '+fmt.idr(v,true):T('gabungSavesPrefix')+' '+fmt.idr(-v,true));
          }
        }),
        zoom:SharedZoom.options({min:0,max:labels.length-1,points:labels.length}),
        /* Zero is the whole point of this chart — it is the line either side
           wins on — so the refitted axis keeps it whatever window is shown. */
        sharedYFit:{auto:{axes:['y'],includeZero:true}},
      },
      scales:{
        x:{ticks:{color:mutedColor,maxTicksLimit:12,font:{size:11},callback:(v,i)=>fmt.salaryLabel(labels[i])},grid:{color:gridColor},title:{display:true,text:T('chart1XTitle'),color:mutedColor}},
        y:{ticks:{color:mutedColor,font:{size:11},callback:v=>fmt.idr(v,true)},grid:{color:gridColor},title:{display:true,text:T('chart2YTitle'),color:mutedColor}},
      }
    }
  };
  if(chartInstance2){
    // New data means a new view: a window left by a pan or a pinch is dropped.
    SharedZoom.resetView(chartInstance2);
    chartInstance2.data.labels=labels;chartInstance2.data.datasets=config.data.datasets;
    chartInstance2.options.scales.x.ticks.color=mutedColor;chartInstance2.options.scales.x.grid.color=gridColor;
    chartInstance2.options.scales.x.title.text=T('chart1XTitle');
    chartInstance2.options.scales.y.ticks.color=mutedColor;chartInstance2.options.scales.y.grid.color=gridColor;
    chartInstance2.options.scales.y.title.text=T('chart2YTitle');
    chartInstance2.options.plugins.zoom=config.options.plugins.zoom;
    chartInstance2.update('none');
  } else {
    chartInstance2=new Chart($('chartCanvas2'),{...config,plugins:[SharedZoom.plugin]});
  }
}

function updateKPIs(state){
  const c=state.summary.current;
  $('kpiPisah').textContent=fmt.idr(c.pisahTax,true);
  $('kpiPisahRate').textContent=T('kpiRateSub')(fmt.pct(c.pisahRate));
  $('kpiGabung').textContent=fmt.idr(c.gabungTax,true);
  $('kpiGabungRate').textContent=T('kpiRateSub')(fmt.pct(c.gabungRate));

  // The saving wears the colour of the way that earns it, the same colour as
  // that way's line on both charts. Neither way is the bad one, so no red.
  const diff=c.diff;
  const absDiff=Math.abs(diff);
  if(absDiff<1000){
    $('kpiSaving').textContent='≈ Rp 0';
    $('kpiSaving').className='value';
    $('kpiWinner').textContent=T('noSignificantDiff');
  } else if(diff>0){
    $('kpiSaving').textContent=fmt.idr(absDiff,true);
    $('kpiSaving').className='value pisah-val';
    $('kpiWinner').textContent=T('pisahWins');
  } else {
    $('kpiSaving').textContent=fmt.idr(absDiff,true);
    $('kpiSaving').className='value gabung-val';
    $('kpiWinner').textContent=T('gabungWins');
  }
}

/* Which way is cheaper on each side of the crossover, read off the sweep
   itself rather than assumed: below it is the row just under the switch. */
function crossoverSides(state){
  const x=state.summary.crossover;
  if(!x) return null;
  const below=state.rows.filter(r=>r.salary<x && Math.abs(r.diff)>=1000).pop();
  const gabungBelow=!below || below.diff<0;
  return { gabungBelow };
}

/* The answer in one sentence: which way of filing is cheaper and by how
   much, then the two totals and where the cheaper way switches. */
function renderVerdict(state){
  const c=state.summary.current;
  const diff=c.diff;
  let title;
  if(Math.abs(diff)<1000) title=T('verdictSame');
  else if(diff>0) title=T('verdictPisah')(fmt.idr(diff,'words'));
  else title=T('verdictGabung')(fmt.idr(-diff,'words'));
  const body=[T('verdictTotals')(fmt.idr(c.pisahTax,'words'), fmt.pct(c.pisahRate), fmt.idr(c.gabungTax,'words'), fmt.pct(c.gabungRate))];
  const rows=state.rows, lo=fmt.salaryLabel(rows[0].salary,true), hi=fmt.salaryLabel(rows[rows.length-1].salary,true);
  const sides=crossoverSides(state);
  if(sides){
    const sal=fmt.salaryLabel(Math.round(state.summary.crossover),true);
    body.push(sides.gabungBelow
      ? T('verdictSwitch')(sal, T('optGabung'), T('optPisah'))
      : T('verdictSwitch')(sal, T('optPisah'), T('optGabung')));
  } else {
    const anyGabung=rows.some(r=>r.diff<=-1000), anyPisah=rows.some(r=>r.diff>=1000);
    if(anyPisah && !anyGabung) body.push(T('verdictAlways')(T('optPisah'), lo, hi));
    else if(anyGabung && !anyPisah) body.push(T('verdictAlways')(T('optGabung'), lo, hi));
  }
  SharedVerdict.set('verdict', {tone:'', title, body: body.join(' ')});
}

function updateSummary(state){
  const c=state.summary.current;
  const s=state.summary;
  const grid=$('summaryGrid');
  // Money in, then what PTKP takes off it, then how high the brackets reach.
  // (The effective rates sit on the cards above.)
  const tiles=[
    {label:T('tileGrosssalary'),value:fmt.idr(c.totalGross,true)},
    {label:T('tileDeductions'),value:fmt.idr(c.totalDeduction,true)},
    {label:T('tileNetIncome'),value:fmt.idr(c.netIncome,true)},
    {label:T('tileHusbandNet'),value:fmt.idr(c.husbandNet,true)},
    {label:T('tileWifeNet'),value:fmt.idr(c.wifeNet,true)},
    {label:T('tilePtkpHusband'),value:fmt.idr(s.ptkpH,true)},
    {label:T('tilePtkpWife'),value:fmt.idr(s.ptkpW,true)},
    {label:T('tileTotalPtkpPisah'),value:fmt.idr(s.ptkpH+s.ptkpW,true)},
    {label:TF('tilePtkpGabungCode'),value:fmt.idr(s.ptkpGabung,true)},
    {label:T('tileTopBracket')+' <span class="tip-icon" data-tip="'+T('tileTopBracketTip')+'">?</span>',value:(c.marginalRate*100).toFixed(0)+'% ('+T('margFrom')+' '+fmt.idr(c.marginalBracketFrom,true)+')'},
  ];
  grid.innerHTML=tiles.map(t=>`<div class="tile"><div class="label">${t.label}</div><div class="value">${t.value}</div></div>`).join('');

  const info=$('crossoverInfo');
  const rows=state.rows, lo=fmt.salaryLabel(rows[0].salary,true), hi=fmt.salaryLabel(rows[rows.length-1].salary,true);
  if(S.splitPct===0 || S.splitPct===100){
    // No income of the wife's to combine makes the two ways equal; no income
    // of the husband's leaves his PTKP unused under Gabung.
    const why=S.splitPct===0 ? T('crossoverNoWifeHtml') : T('crossoverWastedHtml');
    info.innerHTML=`<strong>${T('crossoverWith')} ${splitPctLabel()}${T('crossoverWifePct')}</strong> ${why}<br>${T('crossoverAdjust')}`;
  } else if(s.crossover){
    const sides=crossoverSides(state);
    const sal=fmt.salaryLabel(Math.round(s.crossover),true);
    info.innerHTML='<strong>'+T('crossoverPoint')(sal)+'</strong><br>'+
      (sides.gabungBelow ? TF('crossoverBelowHtml')+' '+TF('crossoverAboveHtml')
                         : TF('crossoverBelowPisahHtml')+' '+TF('crossoverAboveGabungHtml'));
  } else {
    // No switch, so one way is never dearer than the other: say which.
    const anyGabung=rows.some(r=>r.diff<=-1000);
    let note;
    if(anyGabung) note=T('crossoverGabungBetterHtml');
    else if(rows.some(r=>r.diff>=1000)) note=T('crossoverPisahBetterPre')+splitPctLabel()+T('crossoverPisahBetterPost');
    else note=T('crossoverSameHtml');
    info.innerHTML='<strong>'+T('crossoverNoneFound')(lo, hi)+'</strong><br>'+note;
  }
}

function updateDetailTable(rows){
  const wrap=$('detailTable');
  const milestones=[100,150,200,250,300,400,500,600,750,1000,1250,1500,2000,2500,3000,4000,5000];
  const filtered=milestones.map(m=>rows.find(r=>r.salary>=m)).filter(Boolean);
  const seen=new Set();const unique=[];
  filtered.forEach(r=>{if(!seen.has(r.salary)){seen.add(r.salary);unique.push(r);}});

  if(activeTab==='comparison'){
    wrap.innerHTML=`<table>
      <thead>
        <tr>
          <th rowspan="2">${T('tblSalary')}</th>
          <th colspan="2" class="tbl-group-header">${T('tblTaxPayables')}</th>
          <th rowspan="2">${T('tblDifference')}</th>
          <th rowspan="2">${T('tblWinner')}</th>
          <th colspan="2" class="tbl-group-header">${T('tblEffRate')}</th>
        </tr>
        <tr>
          <th>${T('tblPisah')}</th>
          <th>${T('tblGabung')}</th>
          <th>${T('tblPisah')}</th>
          <th>${T('tblGabung')}</th>
        </tr>
      </thead>
      <tbody>${unique.map(r=>{
        // A zero difference is shown as Rp 0, never as "+Rp 0" or "−Rp 0".
        const d=Math.abs(r.diff)<0.5?0:r.diff;
        const same=Math.abs(d)<1000, cls=same?'':d>0?'pisah-val':'gabung-val';
        const w=same?T('tblSame'):d>0?T('tblPisahWin'):T('tblGabungWin');
        return `<tr><td>${fmt.salaryLabel(r.salary)}</td><td>${fmt.idr(r.pisahTax,true)}</td><td>${fmt.idr(r.gabungTax,true)}</td><td class="${cls}">${d>0?'+':''}${fmt.idr(d,true)}</td><td class="${cls}">${w}</td><td>${fmt.pct(r.pisahRate)}</td><td>${fmt.pct(r.gabungRate)}</td></tr>`;
      }).join('')}</tbody></table>`;
  } else if(activeTab==='pisah'){
    wrap.innerHTML=`<table>
      <thead>
        <tr>
          <th rowspan="2">${T('tblSalary')}</th>
          <th colspan="2" class="tbl-group-header">${T('tblNetIncome')}</th>
          <th colspan="2" class="tbl-group-header">${T('tblPTKP')}</th>
          <th colspan="2" class="tbl-group-header">${T('tblTaxableIncome')}</th>
          <th colspan="2" class="tbl-group-header">${T('tblTaxPayables')}</th>
          <th rowspan="2">${T('tblTotalTax')}</th>
        </tr>
        <tr>
          <th>${T('tblHusband')}</th>
          <th>${T('tblWife')}</th>
          <th>${T('tblHusband')}</th>
          <th>${T('tblWife')}</th>
          <th>${T('tblHusband')}</th>
          <th>${T('tblWife')}</th>
          <th>${T('tblHusband')}</th>
          <th class="col-rule">${T('tblWife')}</th>
        </tr>
      </thead>
      <tbody>${unique.map(r=>`<tr><td>${fmt.salaryLabel(r.salary)}</td><td>${fmt.idr(r.husbandNet,true)}</td><td>${fmt.idr(r.wifeNet,true)}</td><td>${fmt.idr(r.ptkpH,true)}</td><td>${fmt.idr(r.ptkpW,true)}</td><td>${fmt.idr(r.taxableH,true)}</td><td>${fmt.idr(r.taxableW,true)}</td><td>${fmt.idr(r.taxH,true)}</td><td>${fmt.idr(r.taxW,true)}</td><td>${fmt.idr(r.pisahTax,true)}</td></tr>`).join('')}</tbody></table>`;
  } else {
    wrap.innerHTML=`<table>
      <thead>
        <tr>
          <th rowspan="2">${T('tblSalary')}</th>
          <th rowspan="2">${T('tblNetIncome')}</th>
          <th rowspan="2">${TF('tblPtkpGabungCode')}</th>
          <th rowspan="2">${T('tblTaxableIncome')}</th>
          <th rowspan="2">${T('tblTotalTax')}</th>
          <th colspan="2" class="tbl-group-header">${T('tblProportional')}</th>
        </tr>
        <tr>
          <th>${T('tblHusband')}</th>
          <th>${T('tblWife')}</th>
        </tr>
      </thead>
      <tbody>${unique.map(r=>`<tr><td>${fmt.salaryLabel(r.salary)}</td><td>${fmt.idr(r.netIncome,true)}</td><td>${fmt.idr(r.ptkpGabung,true)}</td><td>${fmt.idr(r.taxableGabung,true)}</td><td>${fmt.idr(r.gabungTax,true)}</td><td>${fmt.idr(r.taxH_g,true)}</td><td>${fmt.idr(r.taxW_g,true)}</td></tr>`).join('')}</tbody></table>`;
  }
}

/* ── Biaya jabatan cap warning, for deductions typed with the switch off ── */
function capWarnMoney(v){ return 'Rp ' + loc(Math.round(v).toLocaleString('en-US')); }
function capWarnItem(who, amount, cap){
  return who + ' ' + capWarnMoney(amount) + T('warnCapOf') + capWarnMoney(cap);
}

/* ── Main loop ── */
function rerender(){
  readInputs();
  refreshSliderLabels();

  const warn=$('capWarning');
  if(S.splitPct===0){
    warn.style.display='block';
    warn.textContent=T('warnWife0');
  } else if(S.splitPct===100){
    warn.style.display='block';
    warn.textContent=TF('warnHusband0');
  } else {
    warn.style.display='none';
  }

  const bjTotal = S.inputMode === 'individual'
    ? biayaJabatanOf(S.husbandSalary) + biayaJabatanOf(S.wifeSalary)
    : biayaJabatanOf(S.totalSalary*(1-S.splitPct/100)) + biayaJabatanOf(S.totalSalary*S.splitPct/100);
  if(S.inputMode === 'total' && S.deduction > 0 && S.deduction + bjTotal > S.totalSalary){
    warn.style.display='block';
    warn.textContent=T('warnDeductExceed');
  }
  if(S.inputMode === 'individual' && (S.husbandDeduction + biayaJabatanOf(S.husbandSalary) > S.husbandSalary && S.husbandDeduction > 0
      || S.wifeDeduction + biayaJabatanOf(S.wifeSalary) > S.wifeSalary && S.wifeDeduction > 0)){
    warn.style.display='block';
    warn.textContent=T('warnSpouseExceed');
  }

  // Biaya jabatan is 5% of gross, capped at Rp 6,000,000 a year. With the switch
  // off the field carries it and stays free-form (users may model other
  // deductions), so this only flags the cap. With it on the field holds the
  // other deductions only, so there is no cap to flag. Nothing here changes
  // what is computed. Louder warnings above keep priority.
  if(warn.style.display==='none' && !S.biayaJabatan){
    const wf = S.splitPct/100, hf = 1-wf;
    const hGross = S.inputMode==='individual' ? S.husbandSalary    : S.totalSalary*hf;
    const wGross = S.inputMode==='individual' ? S.wifeSalary       : S.totalSalary*wf;
    const hDed   = S.inputMode==='individual' ? S.husbandDeduction : S.deduction*hf;
    const wDed   = S.inputMode==='individual' ? S.wifeDeduction    : S.deduction*wf;
    const over=[];
    if(hDed > biayaJabatanCap(hGross)+0.5) over.push(capWarnItem(T('warnCapH'), hDed, biayaJabatanCap(hGross)));
    if(wDed > biayaJabatanCap(wGross)+0.5) over.push(capWarnItem(T('warnCapW'), wDed, biayaJabatanCap(wGross)));
    if(over.length){
      warn.style.display='block';
      warn.textContent=T('warnCapLead')+over.join('; ')+T('warnCapTail');
    }
  }

  const state=computeModel();
  latestRows=state.rows;

  renderMainChart(state.rows);
  renderDiffChart(state.rows);
  renderVerdict(state);
  updateKPIs(state);
  updateSummary(state);
  updateDetailTable(state.rows);
  renderAssumptions(state);
}

/* ── What this assumes ──
   Built from this household, so every line names a figure the reader entered
   or one the rules derive from it, and a field left at nil says nothing. */
function renderAssumptions(state){
  const c = state.summary.current;
  const id = lang === 'id';
  const L = (en, idText) => id ? idText : en;
  const rp = fmt.full;
  const items = [];

  items.push(L(
    `<strong>Only salary is taxed (PPh 21):</strong> ${rp(c.totalGross)} a year for the household. Other income, income taxed at a final rate and tax already withheld are left out.`,
    `<strong>Hanya gaji yang dihitung (PPh 21):</strong> ${rp(c.totalGross)} per tahun untuk rumah tangga. Penghasilan lain, penghasilan yang dikenai pajak final, dan pajak yang sudah dipotong tidak dihitung.`));

  if (S.biayaJabatan && (c.husbandBJ > 0 || c.wifeBJ > 0)) {
    items.push(L(
      `<strong>Biaya jabatan is 5% of gross, at most Rp 6,000,000 a year,</strong> and comes off each salary first: ${rp(c.husbandBJ)} for the husband and ${rp(c.wifeBJ)} for the wife.`,
      `<strong>Biaya jabatan 5% dari gaji kotor, paling banyak Rp 6.000.000 per tahun,</strong> dikurangkan dari tiap gaji lebih dulu: ${rp(c.husbandBJ)} untuk suami dan ${rp(c.wifeBJ)} untuk istri.`));
  }
  const hDed = c.husbandGross - c.husbandNet - c.husbandBJ, wDed = c.wifeGross - c.wifeNet - c.wifeBJ;
  if (S.inputMode === 'total' && S.deduction > 0) {
    items.push(L(
      `<strong>Your ${rp(S.deduction)} of deductions is shared by salary:</strong> ${rp(hDed)} off the husband's and ${rp(wDed)} off the wife's, before PTKP.`,
      `<strong>Pengurang ${rp(S.deduction)} dibagi menurut gaji:</strong> ${rp(hDed)} dari gaji suami dan ${rp(wDed)} dari gaji istri, sebelum PTKP.`));
  } else if (S.inputMode === 'individual' && (S.husbandDeduction > 0 || S.wifeDeduction > 0)) {
    const capped = S.husbandDeduction > S.husbandSalary || S.wifeDeduction > S.wifeSalary;
    items.push(L(
      `<strong>Deductions come off each salary before PTKP:</strong> ${rp(hDed)} for the husband, ${rp(wDed)} for the wife.` + (capped ? ' A deduction larger than that spouse\'s salary counts only up to the salary.' : ''),
      `<strong>Pengurang dikurangkan dari gaji masing-masing sebelum PTKP:</strong> ${rp(hDed)} untuk suami, ${rp(wDed)} untuk istri.` + (capped ? ' Pengurang yang melebihi gaji pasangan itu hanya dihitung sebesar gajinya.' : '')));
  }

  const dep = S.dependents;
  items.push(L(
    `<strong>Gabung Harta:</strong> the wife's salary comes from one employer and has nothing to do with the husband's work, so her employer's withholding is final (UU PPh Pasal 8 ayat 1). The husband's PTKP is ${rp(c.ptkpH)}, with the married amount${dep ? ' and your ' + dep + (dep === 1 ? ' dependant' : ' dependants') : ''}; the wife's salary is taxed with her own ${rp(c.ptkpW)}.`,
    `<strong>Gabung Harta:</strong> gaji istri berasal dari satu pemberi kerja dan tidak berhubungan dengan pekerjaan suami, jadi potongan pajak dari pemberi kerjanya final (UU PPh Pasal 8 ayat 1). PTKP suami ${rp(c.ptkpH)}, sudah termasuk tambahan untuk status kawin${dep ? ' dan ' + dep + ' tanggunganmu' : ''}; gaji istri dipajaki dengan PTKP istri sendiri ${rp(c.ptkpW)}.`));
  items.push(L(
    `<strong>Pisah Harta (PH or MT):</strong> the tax is worked out on ${rp(c.netIncome)} of combined net income, with a PTKP of ${rp(c.ptkpGabung)} (Pasal 8 ayat 3), then shared between you by net income.`,
    `<strong>Pisah Harta (PH atau MT):</strong> pajak dihitung dari penghasilan neto gabungan ${rp(c.netIncome)}, dengan PTKP ${rp(c.ptkpGabung)} (Pasal 8 ayat 3), lalu dibagi antara suami dan istri menurut penghasilan neto.`));

  const ptkpEdited = S.ptkpBase !== PTKP_BASE_DEFAULT || S.ptkpMarried !== PTKP_MARRIED_DEFAULT ||
    S.ptkpSpouse !== PTKP_SPOUSE_DEFAULT || S.ptkpDependent !== PTKP_DEPENDENT_DEFAULT;
  const bracketsEdited = JSON.stringify(S.brackets.map(b => [b.to, b.rate])) !==
    JSON.stringify(BRACKETS_DEFAULT.map(b => [b.to, b.rate]));
  if (ptkpEdited || bracketsEdited) {
    const what = ptkpEdited && bracketsEdited ? L('PTKP amounts and tax brackets', 'nilai PTKP dan lapisan tarif')
      : ptkpEdited ? L('PTKP amounts', 'nilai PTKP') : L('tax brackets', 'lapisan tarif');
    items.push(L(
      `<strong>Your own ${what} apply,</strong> not the statutory ones.`,
      `<strong>Hitungan ini memakai ${what} yang kamu ubah sendiri,</strong> bukan angka sesuai aturan yang berlaku.`));
  }

  items.push(L(
    `<strong>The charts and table keep the wife's ${splitPctLabel()}% share fixed</strong>${S.deduction > 0 ? ' and the deductions at ' + rp(S.deduction) : ''}, moving the household salary from Rp 100 million to Rp 5 billion a year.`,
    `<strong>Grafik dan tabel memakai porsi istri yang tetap, ${splitPctLabel()}%</strong>${S.deduction > 0 ? ' dan pengurang tetap ' + rp(S.deduction) : ''}, sambil menggeser gaji rumah tangga dari Rp 100 juta sampai Rp 5 miliar per tahun.`));

  $('assumptions').innerHTML = items.map(x => '<li>' + x + '</li>').join('');
}

/* ── Reset ── */
function resetAll(){
  S=JSON.parse(JSON.stringify(DEFAULTS));
  S.brackets=JSON.parse(JSON.stringify(BRACKETS_DEFAULT));
  els.dependents.value=DEFAULTS.dependents;
  els.splitPct.value=DEFAULTS.splitPct;
  putNum(els.totalSalaryInput, DEFAULTS.totalSalary);
  putNum(els.husbandSalaryInput, DEFAULTS.husbandSalary);
  putNum(els.wifeSalaryInput, DEFAULTS.wifeSalary);
  els.deductionInput.value='0';
  els.husbandDeductionInput.value='0';
  els.wifeDeductionInput.value='0';
  els.biayaJabatan.checked=DEFAULTS.biayaJabatan;
  putNum(els.ptkpBase, DEFAULTS.ptkpBase);
  putNum(els.ptkpMarried, DEFAULTS.ptkpMarried);
  putNum(els.ptkpSpouse, DEFAULTS.ptkpSpouse);
  putNum(els.ptkpDependent, DEFAULTS.ptkpDependent);
  setInputMode('total');
  buildBracketEditor();
  rerender();
}

/* ── Quick Start ──
   Each scenario opens from the defaults (resetAll), so the PTKP values and
   brackets go back to statute and nothing left on screen leaks into it. There
   is no Reset button: "Equal incomes" is the page's starting point, so it is
   the way back to it (checked by _ref/quickstart-check.mjs). */
const QUICK_START = {
  even:   { mode: 'total', dependents: 0, totalSalary: 500000000, splitPct: 50 },
  single: { mode: 'total', dependents: 2, totalSalary: 300000000, splitPct: 0 },
  double: { mode: 'individual', dependents: 1, husbandSalary: 400000000, wifeSalary: 300000000 }
};
function applyQuickStart(key){
  const q = QUICK_START[key]; if (!q) return;
  resetAll();
  els.dependents.value = q.dependents;
  if (q.mode === 'total') {
    putNum(els.totalSalaryInput, q.totalSalary);
    els.splitPct.value = q.splitPct;
  } else {
    putNum(els.husbandSalaryInput, q.husbandSalary);
    putNum(els.wifeSalaryInput, q.wifeSalary);
  }
  setInputMode(q.mode);  // rerenders and schedules the save
  document.querySelectorAll('.quick-start-btn').forEach(b => b.classList.toggle('active', b.dataset.preset === key));
}

/* ── Input mode toggle ── */
function setInputMode(mode){
  S.inputMode = mode;
  $('modeTotal').style.display = mode==='total' ? '' : 'none';
  $('modeIndividual').style.display = mode==='individual' ? '' : 'none';
  $('modeBtnTotal').classList.toggle('active', mode==='total');
  $('modeBtnSplit').classList.toggle('active', mode==='individual');
  rerender();
  if (persist) persist.schedule(); // mode is JS state, not a form control
}

/* ── Bracket number formatting helpers ── */
function formatBracketNum(n){ return n===null||n===undefined?'':loc(Number(n).toLocaleString('en-US')); }
function parseBracketNum(str){ return str===''?null:parseInt(str.replace(/[^0-9]/g,''),10)||0; }
function formatBracketInput(el){
  const raw=el.value.replace(/[^0-9]/g,'');
  if(raw===''){el.value='';return;}
  const n=parseInt(raw,10)||0;
  el.value=loc(n.toLocaleString('en-US'));
}

/* ── Bracket editor ── */
function buildBracketEditor(){
  const container = els.bracketsContainer;
  container.innerHTML='';
  S.brackets.forEach((b,i)=>{
    const row = document.createElement('div');
    row.className='bracket-row';

    const fromEl = document.createElement('input');
    fromEl.className='num-input-sm';
    fromEl.type='text';
    fromEl.value=formatBracketNum(b.from);
    fromEl.disabled=true;

    const toEl = document.createElement('input');
    toEl.className='num-input-sm';
    toEl.type='text';
    toEl.inputMode='numeric';
    toEl.placeholder='∞';
    toEl.setAttribute('data-unit','Rp');
    toEl.setAttribute('data-min','0'); toEl.setAttribute('data-max','100000000000000'); toEl.setAttribute('data-grouped','');
    if(b.to!==null) toEl.value=formatBracketNum(b.to);
    toEl.disabled=(i===S.brackets.length-1);
    toEl.addEventListener('input',function(){
      const pos=this.selectionStart, oldLen=this.value.length;
      formatBracketInput(this);
      const newLen=this.value.length;
      this.setSelectionRange(Math.max(0,pos+(newLen-oldLen)),Math.max(0,pos+(newLen-oldLen)));
    });
    toEl.addEventListener('change',()=>{
      // Only the last bracket runs to ∞. Blanking any other row would hide every
      // bracket below it, so put the stored bound back instead.
      if(toEl.value.trim()===''){ buildBracketEditor(); return; }
      // An upper bound can't drop below this bracket's own lower bound.
      S.brackets[i].to=Math.max(parseBracketNum(toEl.value), S.brackets[i].from);
      normalizeBrackets();
      buildBracketEditor();
      rerender();
    });

    const rateEl = document.createElement('input');
    rateEl.className='num-input-sm';
    rateEl.type='number';
    rateEl.min=0;rateEl.max=100;rateEl.step=0.01;
    rateEl.setAttribute('data-unit','%');
    rateEl.value=(b.rate*100).toFixed(2);
    rateEl.addEventListener('change',()=>{
      // Clamp to 0-100 and quantise to the 0.01% the cell displays, so every row is
      // formatted the same way and the number shown is exactly the number taxed.
      const pct=Math.round(Math.max(0,Math.min(100,parseFloat(rateEl.value)||0))*100)/100;
      S.brackets[i].rate=pct/100;
      rateEl.value=pct.toFixed(2);
      rerender();
    });

    row.appendChild(fromEl);
    row.appendChild(toEl);
    row.appendChild(rateEl);
    container.appendChild(row);
  });
}

/* ── PNG ── */
/* Exports are drawn from the chart at its desktop size, whatever the screen
   (SharedExport in shared.js), so a phone exports the same picture a laptop does. */
function downloadChartPng(canvasId){
  var args = arguments;
  return SharedExport.atDesktopSize(canvasId, function(){ return downloadChartPngAtSize.apply(null, args); });
}
function downloadChartPngAtSize(canvasId, filename, chartTitle, legendId, shouldDownload = true) {
  const src = document.getElementById(canvasId);
  if(!src) return;
  const dpr = window.devicePixelRatio || 1;
  const OUT = 3;
  const chartW = Math.round(src.width / dpr * OUT);
  const chartH = Math.round(src.height / dpr * OUT);
  const isLight = document.body.classList.contains('light');
  const bgColor = isLight ? '#ffffff' : '#0F1728';
  const fgColor = isLight ? '#14203A' : '#EAF1FF';
  const FONT = '"DM Sans", sans-serif';

  // Visible entries with the mark each one draws, so the exported key and the
  // page's key are the same key.
  const legendItems = legendId ? SharedLegend.itemsOf(legendId) : [];

  const titleFontPx = Math.round(14 * OUT);
  const legendFontPx = Math.round(11 * OUT);
  const titleH = chartTitle ? Math.round(40 * OUT) : 0;
  // The key is packed into as many rows as it needs, and the watermark gets a
  // strip of its own: on one assumed row a wide key ran off the canvas, and
  // straight through the watermark on its way out.
  const markW = SharedLegend.W * OUT, legGap = Math.round(7 * OUT), legPad = Math.round(20 * OUT);
  const legMargin = Math.round(16 * OUT), legRowH = Math.round(22 * OUT);
  const wmH = Math.round(26 * OUT);
  const measureCtx = document.createElement('canvas').getContext('2d');
  measureCtx.font = `500 ${legendFontPx}px ${FONT}`;
  const legendRows = legendItems.length
    ? SharedLegend.layout(legendItems, s => measureCtx.measureText(s).width,
                          chartW - legMargin * 2, markW, legGap, legPad)
    : [];
  const legendH = legendRows.length ? legendRows.length * legRowH + Math.round(8 * OUT) : 0;

  const tmp = document.createElement('canvas');
  tmp.width = chartW;
  tmp.height = chartH + titleH + legendH + wmH;
  const ctx = tmp.getContext('2d');

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, tmp.width, tmp.height);

  if(chartTitle){
    ctx.font = `700 ${titleFontPx}px ${FONT}`;
    ctx.fillStyle = fgColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(chartTitle, tmp.width / 2, titleH / 2);
  }

  ctx.drawImage(src, 0, titleH, chartW, chartH);

  if(legendRows.length){
    ctx.font = `500 ${legendFontPx}px ${FONT}`;
    ctx.textBaseline = 'middle';
    const ly = titleH + chartH + Math.round(4 * OUT);
    legendRows.forEach((row, ri) => {
      let x = Math.max(legMargin, (tmp.width - row.width) / 2);
      const cy = ly + legRowH * ri + legRowH / 2;
      row.items.forEach(item => {
        SharedLegend.paint(ctx, item.swatch || {color:item.color}, x, cy, OUT);
        x += markW + legGap;
        ctx.fillStyle = fgColor;
        ctx.textAlign = 'left';
        ctx.fillText(item.label, x, cy);
        x += ctx.measureText(item.label).width + legPad;
      });
    });
  }

  ctx.save();
  ctx.globalAlpha = 0.22;
  ctx.font = `500 ${Math.round(11 * OUT)}px ${FONT}`;
  ctx.fillStyle = '#1a1a1a';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  {
    const wmText = 'Made using tool.adjiebrotots.com/pisahvsgabung';
    const wmX = tmp.width - Math.round(12 * OUT);
    const wmY = tmp.height - Math.round(12 * OUT);
    const wmTextW = ctx.measureText(wmText).width;
    const wmLogoSize = Math.round(13 * OUT);
    if(wmLogoImg.complete && wmLogoImg.naturalWidth){
      ctx.drawImage(wmLogoImg, wmX - wmTextW - Math.round(4 * OUT) - wmLogoSize, wmY - wmLogoSize + Math.round(2 * OUT), wmLogoSize, wmLogoSize);
    }
    ctx.fillText(wmText, wmX, wmY);
  }
  ctx.restore();

  if(shouldDownload){
    const a = document.createElement('a');
    a.href = tmp.toDataURL('image/png');
    a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
  }
  return tmp;
}

/* Exports are drawn from the chart at its desktop size, whatever the screen
   (SharedExport in shared.js), so a phone exports the same picture a laptop does. */
function downloadChartSvg(canvasId){
  var args = arguments;
  return SharedExport.atDesktopSize(canvasId, function(){ return downloadChartSvgAtSize.apply(null, args); });
}
function downloadChartSvgAtSize(canvasId, filename, chartTitle, legendId) {
  const src = document.getElementById(canvasId);
  if(!src) return;
  const dpr = window.devicePixelRatio || 1;
  const chartW = Math.round(src.width / dpr);
  const chartH = Math.round(src.height / dpr);
  const isLight = document.body.classList.contains('light');
  const bgColor = isLight ? '#ffffff' : '#0F1728';
  const fgColor = isLight ? '#14203A' : '#EAF1FF';
  const FONT = 'DM Sans, sans-serif';
  // Visible entries with the mark each one draws, so the exported key and the
  // page's key are the same key.
  const legendItems = legendId ? SharedLegend.itemsOf(legendId) : [];
  const titleH = chartTitle ? 40 : 0;
  // Same packing as the PNG, and the same strip kept clear for the watermark.
  const markW = SharedLegend.W, legGap = 7, legPad = 20, legMargin = 16, legRowH = 22, wmH = 26;
  const legMeasure = document.createElement('canvas').getContext('2d');
  legMeasure.font = '500 11px DM Sans, sans-serif';
  const legendRows = legendItems.length
    ? SharedLegend.layout(legendItems, s => legMeasure.measureText(s).width,
                          chartW - legMargin * 2, markW, legGap, legPad)
    : [];
  const legendH = legendRows.length ? legendRows.length * legRowH + 8 : 0;
  const svgW = chartW, svgH = chartH + titleH + legendH + wmH;
  const NS = 'http://www.w3.org/2000/svg', xl = 'http://www.w3.org/1999/xlink';
  const svg = document.createElementNS(NS,'svg');
  svg.setAttribute('xmlns',NS); svg.setAttribute('xmlns:xlink',xl);
  svg.setAttribute('width',svgW); svg.setAttribute('height',svgH);
  svg.setAttribute('viewBox',`0 0 ${svgW} ${svgH}`);
  const bgRect = document.createElementNS(NS,'rect');
  bgRect.setAttribute('width',svgW); bgRect.setAttribute('height',svgH); bgRect.setAttribute('fill',bgColor);
  svg.appendChild(bgRect);
  if(chartTitle){
    const t = document.createElementNS(NS,'text');
    t.setAttribute('x',svgW/2); t.setAttribute('y',titleH/2);
    t.setAttribute('text-anchor','middle'); t.setAttribute('dominant-baseline','middle');
    t.setAttribute('font-family',FONT); t.setAttribute('font-size','14'); t.setAttribute('font-weight','700'); t.setAttribute('fill',fgColor);
    t.textContent = chartTitle; svg.appendChild(t);
  }
  const img = document.createElementNS(NS,'image');
  img.setAttribute('x',0); img.setAttribute('y',titleH);
  img.setAttribute('width',chartW); img.setAttribute('height',chartH);
  // Plain href first: SVG 2 viewers (and some converters) ignore xlink:href,
  // which left the chart blank with only the title, legend and logo showing.
  const chartHref = src.toDataURL('image/png');
  img.setAttribute('href',chartHref); img.setAttributeNS(xl,'href',chartHref);
  svg.appendChild(img);
  legendRows.forEach((row, ri) => {
    let x = Math.max(legMargin, (svgW - row.width) / 2);
    const cy = titleH + chartH + 4 + legRowH * ri + legRowH / 2;
    row.items.forEach(item => {
      svg.appendChild(SharedLegend.svgNode(item.swatch || {color:item.color}, x, cy, 1));
      x += markW + legGap;
      const lt = document.createElementNS(NS,'text');
      lt.setAttribute('x',x); lt.setAttribute('y',cy);
      lt.setAttribute('dominant-baseline','middle'); lt.setAttribute('font-family',FONT);
      lt.setAttribute('font-size','11'); lt.setAttribute('font-weight','500'); lt.setAttribute('fill',fgColor);
      lt.textContent = item.label; svg.appendChild(lt);
      x += legMeasure.measureText(item.label).width + legPad;
    });
  });
  // Watermark text is baked to glyph outlines (WM_PATH) so the exported
  // SVG carries no editable/searchable string; renders identically.
  const wm = document.createElementNS(NS,'path');
  wm.setAttribute('d', WM_PATH);
  wm.setAttribute('transform', 'translate(' + (svgW-12-WM_PATH_W) + ',' + (svgH-12) + ')');
  wm.setAttribute('fill','#1a1a1a'); wm.setAttribute('opacity','0.22');
  svg.appendChild(wm);
  const wmLogoSize = 13;
  const wmTextW = WM_PATH_W;
  const wmLogo = document.createElementNS(NS,'image');
  wmLogo.setAttribute('href', WM_LOGO_SRC);
  wmLogo.setAttributeNS('http://www.w3.org/1999/xlink','href', WM_LOGO_SRC);
  wmLogo.setAttribute('width', wmLogoSize);
  wmLogo.setAttribute('height', wmLogoSize);
  wmLogo.setAttribute('x', svgW - 12 - wmTextW - 4 - wmLogoSize);
  wmLogo.setAttribute('y', svgH - 12 - wmLogoSize + 2);
  wmLogo.setAttribute('opacity', '0.22');
  svg.appendChild(wmLogo);
  const xml = '<?xml version="1.0" encoding="utf-8"?>\n' + new XMLSerializer().serializeToString(svg);
  const blob = new Blob([xml],{type:'image/svg+xml;charset=utf-8'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href=url; a.download=filename;
  document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
}
els.chart1PngBtn.addEventListener('click', () => downloadChartPng('chartCanvas', 'pisah_vs_gabung_chart1.png', T('chart1Title'), 'chartLegend'));
els.chart1CopyPngBtn.addEventListener('click', () => {
  SharedShare.copyImage(() => downloadChartPng('chartCanvas', 'pisah_vs_gabung_chart1.png', T('chart1Title'), 'chartLegend', false), els.chart1CopyPngBtn);
});
els.chart2PngBtn.addEventListener('click', () => downloadChartPng('chartCanvas2', 'pisah_vs_gabung_chart2.png', T('chart2Title'), 'chartLegend2'));
els.chart2CopyPngBtn.addEventListener('click', () => {
  SharedShare.copyImage(() => downloadChartPng('chartCanvas2', 'pisah_vs_gabung_chart2.png', T('chart2Title'), 'chartLegend2', false), els.chart2CopyPngBtn);
});
els.chart1SvgBtn.addEventListener('click', () => downloadChartSvg('chartCanvas', 'pisah_vs_gabung_chart1.svg', T('chart1Title'), 'chartLegend'));
els.chart2SvgBtn.addEventListener('click', () => downloadChartSvg('chartCanvas2', 'pisah_vs_gabung_chart2.svg', T('chart2Title'), 'chartLegend2'));

/* ── CSV ── */
function downloadCsv(){
  if(!latestRows.length)return;
  // Column names follow the words on screen (see the note above LANG).
  const h=['Salary_Mio','HusbandGross','WifeGross','Deduction','NetIncome','PTKP_H_Gabung','PTKP_W_Gabung','TaxableH_Gabung','TaxableW_Gabung','TaxH_Gabung','TaxW_Gabung','TotalTax_Gabung','PTKP_Pisah','Taxable_Pisah','TotalTax_Pisah','Difference_PisahMinusGabung','Winner','EffRate_Gabung','EffRate_Pisah'];
  const lines=latestRows.map(r=>{
    const w=Math.abs(r.diff)<1000?'Same':r.diff>0?'Gabung':'Pisah';
    return [r.salary,r.husbandGross,r.wifeGross,r.totalDeduction,r.netIncome,r.ptkpH,r.ptkpW,r.taxableH,r.taxableW,r.taxH,r.taxW,r.pisahTax,r.ptkpGabung,r.taxableGabung,r.gabungTax,r.diff,w,(r.pisahRate*100).toFixed(2)+'%',(r.gabungRate*100).toFixed(2)+'%'].join(',');
  });
  const csv='# Made using tool.adjiebrotots.com/pisahvsgabung\n'+[h.join(','),...lines].join('\n');
  const blob=new Blob([csv],{type:'text/csv;charset=utf-8;'});
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');a.href=url;a.download='pisah_vs_gabung_harta.csv';
  document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);
}

/* ── Event wiring ── */
['input','change'].forEach(evt=>{
  els.splitPct.addEventListener(evt,rerender);
});

[els.totalSalaryInput, els.deductionInput, els.husbandSalaryInput, els.wifeSalaryInput, els.husbandDeductionInput, els.wifeDeductionInput].forEach(el=>{
  SharedFmt.attachCurrencyInput(el, {maxDecimals:0, onChange: rerender});
});

[els.ptkpBase, els.ptkpMarried, els.ptkpSpouse, els.ptkpDependent].forEach(el=>{
  el.addEventListener('input',function(){
    const pos=this.selectionStart, oldLen=this.value.length;
    formatBracketInput(this);
    const newLen=this.value.length;
    this.setSelectionRange(Math.max(0,pos+(newLen-oldLen)),Math.max(0,pos+(newLen-oldLen)));
    rerender();
  });
  el.addEventListener('blur',function(){ formatBracketInput(this); rerender(); });
});

/* The two modes describe the same household, so a click carries the figures
   across rather than showing the other mode's old ones: Rp 500,000,000 split
   40% to the wife becomes Rp 300,000,000 and Rp 200,000,000, and the
   deduction is split by the same share, as Total mode splits it. The way back
   adds them up, but the share slider holds whole percents and Total mode
   splits a deduction pro rata, so a split it cannot hold (400M and 300M is
   42.857%) lands on the nearest one. Only a click converts; a Quick Start or
   the mini cache picks a mode with its own figures. */
// keep: ids a #load link has set itself (see the AI links at the end), left as they are.
function carryAcrossModes(to, keep){
  if(to === S.inputMode) return;
  const kept = id => !!keep && keep.indexOf(id) >= 0;
  const rp = el => Math.max(0, SharedFmt.parseFormatted(el.value) || 0);
  const put = (el, n) => { if(!kept(el.id)) putNum(el, Math.round(n)); };
  if(to === 'individual'){
    const total = rp(els.totalSalaryInput), ded = rp(els.deductionInput);
    const share = Math.max(0, Math.min(100, parseFloat(els.splitPct.value) || 0)) / 100;
    const wife = Math.round(total*share), wifeDed = Math.round(ded*share);
    put(els.husbandSalaryInput, total - wife);       put(els.wifeSalaryInput, wife);
    put(els.husbandDeductionInput, ded - wifeDed);   put(els.wifeDeductionInput, wifeDed);
  } else {
    const h = rp(els.husbandSalaryInput), w = rp(els.wifeSalaryInput);
    put(els.totalSalaryInput, h + w);
    put(els.deductionInput, rp(els.husbandDeductionInput) + rp(els.wifeDeductionInput));
    if(h + w > 0 && !kept('splitPct')) els.splitPct.value = Math.round(w/(h + w)*100);
  }
}
$('modeBtnTotal').addEventListener('click',()=>{ carryAcrossModes('total'); setInputMode('total'); });
$('modeBtnSplit').addEventListener('click',()=>{ carryAcrossModes('individual'); setInputMode('individual'); });

els.dependents.addEventListener('change',rerender);
els.biayaJabatan.addEventListener('change',rerender);
document.querySelectorAll('.quick-start-btn').forEach(btn=>btn.addEventListener('click',()=>applyQuickStart(btn.dataset.preset)));
els.downloadBtn.addEventListener('click',downloadCsv);

document.querySelectorAll('.ctrl-tab').forEach(btn=>{
  btn.addEventListener('click',()=>{
    document.querySelectorAll('.ctrl-tab').forEach(b=>b.classList.remove('active'));
    document.querySelectorAll('.ctrl-panel').forEach(p=>p.classList.remove('active'));
    btn.classList.add('active');
    $('tab-'+btn.dataset.tab).classList.add('active');
  });
});

document.querySelectorAll('.tab-btn').forEach(btn=>{
  btn.addEventListener('click',()=>{
    document.querySelectorAll('.tab-btn').forEach(b=>b.classList.remove('active'));
    btn.classList.add('active');
    activeTab=btn.dataset.scenario;
    if(latestRows.length)updateDetailTable(latestRows);
  });
});

$('themeToggle').addEventListener('click',()=>{
  document.body.classList.toggle('light');
  $('themeToggle').textContent=document.body.classList.contains('light')?'🌙 Dark':'☀️ Light';
  if(latestRows&&latestRows.length){
    if(chartInstance){chartInstance.destroy();chartInstance=null;}
    if(chartInstance2){chartInstance2.destroy();chartInstance2=null;}
    rerender();
  }
});

$('chartResetZoom').addEventListener('click',()=>{if(chartInstance)chartInstance.resetZoom();});
$('chartResetZoom2').addEventListener('click',()=>{if(chartInstance2)chartInstance2.resetZoom();});

$('chartCanvas').addEventListener('mouseleave',()=>{$('hoverBox').textContent=T('hoverBox1');});
$('chartCanvas2').addEventListener('mouseleave',()=>{$('hoverBox2').textContent=T('hoverBox2');});

/* ── Init ── */
// Dependants: a count of 0 to 3 is one tap. The <select> stays as the field
// the tool reads and the mini cache saves; the buttons follow it.
SharedSeg.fromSelect(els.dependents, { labelOf: o => o.value, ariaLabel: T('dependentsLabel') });
// The table is the most specific thing on the page, so it opens closed.
SharedFold.attach($('detailSection'), { key: 'pisahvsgabung', bodies: ['#tableUnitNote', '#tableTabs', '#detailTable'] });
buildBracketEditor();
rerender();

/* ── Mini cache ────────────────────────────────────────────────────────────
   Persist the salary/deduction/PTKP inputs (plain form controls) plus the
   input mode and any edited tax brackets (JS state) so a returning user keeps
   their previous scenario. */
/* State saved before the biaya jabatan switch existed has no value for it, and
   back then the deduction fields were the only deductions, biaya jabatan
   included if the reader typed it. So it opens with the switch off and computes
   what it did. The cache, a scenario file and a Share link all land here. */
function migrateBiayaJabatan(saved){
  const f = saved && (saved.__fields || saved);
  if (!f || typeof f !== 'object' || Object.prototype.hasOwnProperty.call(f, 'c:biayaJabatan')) return;
  els.biayaJabatan.checked = false;
}

persist = Persist.init('pisahvsgabung', {
  onRestore: function(saved){ migrateBiayaJabatan(saved); setInputMode(S.inputMode || 'total'); buildBracketEditor(); rerender(); },
  extra: {
    save: function(){ return { mode: S.inputMode, brackets: S.brackets }; },
    restore: function(e){
      // An AI link that switches the way income is entered hands the other view's figures over
      // first, as the buttons do, except what the link set itself (agentPatch). save() never
      // writes the note, so a saved scenario never has one.
      if (e && e.agentCarry && (e.mode === 'total' || e.mode === 'individual')) carryAcrossModes(e.mode, e.agentCarry.keep);
      if (e && e.mode) S.inputMode = e.mode;
      if (e && Array.isArray(e.brackets) && e.brackets.length) { S.brackets = e.brackets; normalizeBrackets(); }
    }
  }
});
// One namespace for the English and Indonesian pages, so a file saved on one
// opens on the other.
SharedScenario.mount('.quick-start-row', { tool: 'pisahvsgabung', persist: persist });

/* ── AI assistant links (SharedAgent in shared.js) ─────────────────────────
   #load&qs=<even|single|double>&<field id>=<value>... opens the page set up by
   a chatbot. The fields need nothing here, and the Quick Starts are the
   buttons' own. Two things live outside the fields, and arrive as they ride in
   extra (the keys of Persist's extra above stay as they are):
     inputMode=total|individual     the way income is entered (extra.mode)
     brackets=<upTo>:<rate>,...     the PPh 21 ladder (extra.brackets): each
         bracket's upper limit in Rp a year and its rate in %, the last one
         open-ended whatever limit it is given, as in the editor (at most as
         many brackets as the editor has). Statute unless a link sends others.
   A link that names a figure only one way of entering income uses switches to
   that way, as a person would before typing it (and hands the other way's
   figures over, as the buttons do, for what the link did not set). The hand-over
   is a note in extra (agentCarry), acted on in restore() above. The brackets
   are the statutory ones the tool opens with, so nothing here exposes them
   beyond what the editor already lets a reader change. */
const AGENT_VIEWS = {
  total: ['totalSalaryInput', 'splitPct', 'deductionInput'],
  individual: ['husbandSalaryInput', 'wifeSalaryInput', 'husbandDeductionInput', 'wifeDeductionInput']
};
const AGENT_MODE_LABEL = { total: 'modeTotalBtn', individual: 'modeSplitBtn' };
const AGENT_TEXT = {
  en: { oneOf: 'not one of total, individual', shape: 'expected <upTo>:<rate>', first: n => 'only the first ' + n + ' were used',
        rising: 'each limit must be above the one before it', only: (ids, view) => ids.join(', ') + ': counts only when income is entered as ' + view,
        upTo: 'up to ', above: 'above ', flat: 'on all income' },
  id: { oneOf: 'bukan salah satu dari total, individual', shape: 'seharusnya <upTo>:<rate>', first: n => 'hanya ' + n + ' pertama yang dipakai',
        rising: 'setiap batas harus di atas batas sebelumnya', only: (ids, view) => ids.join(', ') + ': hanya berlaku bila penghasilan diisi sebagai ' + view,
        upTo: 'sampai ', above: 'di atas ', flat: 'untuk seluruh penghasilan' }
};
function agentT(){ return AGENT_TEXT[lang] || AGENT_TEXT.en; }
function agentInputMode(raw, extra, api){
  let v = String(raw);
  try { v = decodeURIComponent(v.replace(/\+/g, ' ')); } catch(e){}
  v = v.trim().toLowerCase();
  const hit = Object.keys(AGENT_MODE_LABEL).find(k => k === v || ['en', 'id'].some(l => LANG[l][AGENT_MODE_LABEL[k]].toLowerCase() === v));
  if(!hit){ api.error('inputMode "' + v.slice(0, 30) + '": ' + agentT().oneOf); return false; }
  extra.mode = hit;
  return { value: T(AGENT_MODE_LABEL[hit]) };
}
function agentBrackets(raw, extra, api){
  const t = agentT(), max = BRACKETS_DEFAULT.length, items = api.items(raw), rows = [];
  if(items.length > max) api.error('brackets: ' + t.first(max));
  const bad = parts => { api.error('brackets "' + parts.join(':').slice(0, 40) + '": ' + t.shape); return false; };
  const list = items.slice(0, max);
  let prev = -1;
  for(let i = 0; i < list.length; i++){
    const parts = list[i], last = i === list.length - 1;
    const rate = parts.length === 2 ? api.number(parts[1]) : NaN;
    if(!isFinite(rate)) return bad(parts);
    const pct = Math.round(Math.max(0, Math.min(100, rate)) * 100) / 100;
    if(pct !== rate) api.clamp('brackets', parts[1], String(pct));
    let to = null;
    if(!last){
      const up = api.number(parts[0]);
      if(!isFinite(up) || up < 0) return bad(parts);
      to = Math.min(100000000000000, Math.round(up));
      if(to <= prev){ api.error('brackets: ' + t.rising); return false; }
      prev = to;
    }
    rows.push({ from: 0, to, rate: pct / 100 });
  }
  if(!rows.length) return false;
  extra.brackets = rows;
  const rp = n => 'Rp ' + loc(n.toLocaleString('en-US')), pc = r => loc(+(r * 100).toFixed(2)) + '%';
  return { value: rows.map((b, i) => pc(b.rate) + ' ' + (b.to !== null ? t.upTo + rp(b.to)
    : i ? t.above + rp(rows[i - 1].to) : t.flat)).join(', ') };
}
function agentPatch(extra, api){
  const was = S.inputMode === 'individual' ? 'individual' : 'total';   // the page as the Quick Start left it
  const named = v => AGENT_VIEWS[v].filter(id => api.given(id));
  let now = was;
  if(!api.given('inputMode') || !(extra.mode === 'total' || extra.mode === 'individual')){
    // Said outright, or else the way the figures the link names are entered.
    if(named('individual').length && !named('total').length) now = 'individual';
    else if(named('total').length && !named('individual').length) now = 'total';
    extra.mode = now;
  } else now = extra.mode;
  const other = now === 'total' ? 'individual' : 'total';
  if(named(other).length) api.error(agentT().only(named(other), T(AGENT_MODE_LABEL[other])));
  if(now !== was) extra.agentCarry = { keep: named(now) };
}
function agentDescribe(key){
  if(key === 'inputMode') return { label: T('inputMethodLabel'), el: document.querySelector('.input-mode-toggle') };
  if(key === 'brackets') return { label: T('bracketSectionLabel'), el: els.bracketsContainer };
  return null;
}
if(window.SharedAgent) SharedAgent.register({
  tool: 'pisahvsgabung',
  compact: { inputMode: agentInputMode, brackets: agentBrackets },
  patch: agentPatch,
  describe: agentDescribe
});

// For the guide (guides/scenes.js and guides/_sensitivity.mjs): the model as the page computes it,
// read from the form as it stands. Nothing here changes what the page does.
window.__PVG = { readInputs, computeModel, state: () => S };

})();
