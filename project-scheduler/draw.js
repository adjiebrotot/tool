/* Project Scheduler: the drawings.

   The Gantt chart and the arrow diagram are each laid out once as a scene, a
   flat list of shapes (rect, line, path, circle, poly, text) in pixels, with
   their colours already resolved from the theme. The same scene is written
   as the SVG on the page, as the SVG a reader downloads and onto the canvas
   of the PNG, so the three can never disagree.

   Loaded after engine.js as window.PSDraw. Reads nothing from the page but
   the theme's colour tokens and the webfonts it measures text in.           */
(function (global) {
  'use strict';
  var PS = global.PSched;
  var MS_DAY = 86400000;
  var SANS = "'DM Sans',system-ui,-apple-system,sans-serif";
  var MONO = "'DM Mono',ui-monospace,monospace";

  // The watermark, baked to outlines by _ref/bake-watermark.py (500 weight):
  // "Made using tool.adjiebrotots.com/project-scheduler".
  var WM_PATH = "M0.82 0V-7.7H2.12L4.66 -2.48L7.19 -7.7H8.49V0H7.39V-5.76L5.08 -1.04H4.24L1.92 -5.74V0ZM11.9 0.13Q11.24 0.13 10.79 -0.11Q10.35 -0.35 10.13 -0.75Q9.91 -1.15 9.91 -1.62Q9.91 -2.17 10.19 -2.56Q10.47 -2.96 11 -3.17Q11.53 -3.38 12.26 -3.38H13.68Q13.68 -3.89 13.55 -4.23Q13.43 -4.57 13.15 -4.74Q12.87 -4.9 12.42 -4.9Q11.94 -4.9 11.61 -4.68Q11.27 -4.45 11.19 -4H10.09Q10.15 -4.58 10.48 -4.98Q10.8 -5.39 11.31 -5.6Q11.82 -5.82 12.42 -5.82Q13.2 -5.82 13.73 -5.54Q14.25 -5.27 14.52 -4.77Q14.78 -4.27 14.78 -3.58V0H13.82L13.73 -0.94Q13.62 -0.72 13.45 -0.52Q13.28 -0.33 13.05 -0.18Q12.83 -0.03 12.54 0.05Q12.25 0.13 11.9 0.13ZM12.11 -0.76Q12.45 -0.76 12.73 -0.91Q13.01 -1.05 13.22 -1.31Q13.42 -1.56 13.54 -1.87Q13.65 -2.19 13.66 -2.54V-2.6H12.37Q11.9 -2.6 11.61 -2.49Q11.32 -2.37 11.19 -2.16Q11.06 -1.95 11.06 -1.69Q11.06 -1.4 11.19 -1.2Q11.31 -0.99 11.55 -0.88Q11.78 -0.76 12.11 -0.76ZM18.67 0.13Q17.9 0.13 17.3 -0.25Q16.71 -0.64 16.38 -1.31Q16.05 -1.99 16.05 -2.84Q16.05 -3.71 16.38 -4.38Q16.72 -5.05 17.32 -5.43Q17.92 -5.82 18.71 -5.82Q19.35 -5.82 19.83 -5.56Q20.31 -5.31 20.59 -4.84V-7.92H21.69V0H20.7L20.6 -0.87Q20.43 -0.61 20.17 -0.38Q19.91 -0.15 19.54 -0.01Q19.17 0.13 18.67 0.13ZM18.87 -0.82Q19.39 -0.82 19.77 -1.07Q20.16 -1.32 20.37 -1.78Q20.58 -2.23 20.58 -2.84Q20.58 -3.46 20.37 -3.91Q20.16 -4.37 19.77 -4.61Q19.39 -4.86 18.87 -4.86Q18.38 -4.86 18 -4.61Q17.61 -4.37 17.39 -3.91Q17.17 -3.46 17.17 -2.85Q17.17 -2.23 17.39 -1.78Q17.61 -1.32 18 -1.07Q18.38 -0.82 18.87 -0.82ZM25.7 0.13Q24.91 0.13 24.3 -0.24Q23.69 -0.61 23.35 -1.27Q23 -1.94 23 -2.83Q23 -3.72 23.34 -4.4Q23.68 -5.07 24.3 -5.44Q24.91 -5.82 25.71 -5.82Q26.55 -5.82 27.12 -5.45Q27.7 -5.08 28.01 -4.46Q28.31 -3.84 28.31 -3.09Q28.31 -2.98 28.31 -2.86Q28.31 -2.74 28.3 -2.59H23.81V-3.36H27.22Q27.2 -4.1 26.77 -4.5Q26.34 -4.91 25.7 -4.91Q25.26 -4.91 24.89 -4.7Q24.53 -4.49 24.3 -4.08Q24.08 -3.67 24.08 -3.05V-2.74Q24.08 -2.11 24.3 -1.67Q24.52 -1.23 24.88 -1.01Q25.25 -0.78 25.69 -0.78Q26.24 -0.78 26.57 -1Q26.9 -1.22 27.05 -1.61H28.16Q28.01 -1.11 27.68 -0.72Q27.34 -0.32 26.84 -0.1Q26.34 0.13 25.7 0.13ZM34.49 0.13Q33.84 0.13 33.36 -0.12Q32.89 -0.37 32.63 -0.88Q32.37 -1.4 32.37 -2.16V-5.69H33.47V-2.29Q33.47 -1.54 33.81 -1.17Q34.16 -0.8 34.78 -0.8Q35.2 -0.8 35.54 -1Q35.87 -1.19 36.07 -1.56Q36.27 -1.94 36.27 -2.48V-5.69H37.37V0H36.39L36.31 -0.92Q36.08 -0.43 35.6 -0.15Q35.12 0.13 34.49 0.13ZM41.04 0.13Q40.28 0.13 39.75 -0.11Q39.22 -0.34 38.94 -0.77Q38.66 -1.19 38.6 -1.75H39.72Q39.76 -1.48 39.92 -1.26Q40.07 -1.03 40.35 -0.9Q40.63 -0.76 41.04 -0.76Q41.4 -0.76 41.64 -0.87Q41.88 -0.97 42 -1.16Q42.12 -1.34 42.12 -1.58Q42.12 -1.9 41.97 -2.07Q41.82 -2.25 41.53 -2.35Q41.24 -2.44 40.82 -2.5Q40.37 -2.58 40 -2.69Q39.63 -2.81 39.36 -3Q39.08 -3.19 38.94 -3.48Q38.79 -3.77 38.79 -4.17Q38.79 -4.65 39.04 -5.02Q39.3 -5.4 39.78 -5.61Q40.26 -5.82 40.91 -5.82Q41.87 -5.82 42.42 -5.38Q42.98 -4.95 43.08 -4.16H42.02Q41.96 -4.52 41.67 -4.72Q41.38 -4.92 40.9 -4.92Q40.4 -4.92 40.14 -4.74Q39.88 -4.55 39.88 -4.24Q39.88 -4.02 40.01 -3.85Q40.14 -3.68 40.42 -3.56Q40.71 -3.44 41.17 -3.37Q41.82 -3.27 42.28 -3.1Q42.74 -2.93 42.99 -2.59Q43.25 -2.26 43.24 -1.66Q43.24 -1.1 42.97 -0.7Q42.69 -0.3 42.2 -0.08Q41.71 0.13 41.04 0.13ZM44.65 0V-5.69H45.75V0ZM45.2 -6.69Q44.89 -6.69 44.68 -6.89Q44.48 -7.09 44.48 -7.39Q44.48 -7.69 44.68 -7.88Q44.89 -8.07 45.2 -8.07Q45.51 -8.07 45.72 -7.88Q45.93 -7.69 45.93 -7.39Q45.93 -7.09 45.72 -6.89Q45.51 -6.69 45.2 -6.69ZM47.35 0V-5.69H48.33L48.4 -4.77Q48.65 -5.26 49.13 -5.54Q49.61 -5.82 50.24 -5.82Q50.89 -5.82 51.37 -5.56Q51.84 -5.31 52.1 -4.79Q52.36 -4.28 52.36 -3.51V0H51.26V-3.4Q51.26 -4.13 50.91 -4.51Q50.57 -4.88 49.94 -4.88Q49.53 -4.88 49.19 -4.69Q48.85 -4.49 48.65 -4.12Q48.45 -3.74 48.45 -3.2V0ZM56.14 2.55Q55.35 2.55 54.77 2.36Q54.18 2.17 53.85 1.77Q53.53 1.38 53.53 0.8Q53.53 0.49 53.66 0.18Q53.8 -0.13 54.09 -0.41Q54.39 -0.68 54.89 -0.9L55.55 -0.41Q54.96 -0.19 54.77 0.1Q54.57 0.4 54.57 0.69Q54.57 1.02 54.77 1.24Q54.97 1.46 55.32 1.57Q55.67 1.68 56.13 1.68Q56.58 1.68 56.91 1.56Q57.23 1.45 57.41 1.23Q57.59 1.01 57.59 0.72Q57.59 0.32 57.32 0.08Q57.06 -0.15 56.27 -0.19Q55.64 -0.24 55.19 -0.32Q54.75 -0.4 54.45 -0.5Q54.14 -0.61 53.94 -0.75Q53.73 -0.88 53.58 -1.02V-1.28L54.7 -2.39L55.62 -2.09L54.38 -0.99L54.61 -1.5Q54.73 -1.42 54.84 -1.35Q54.96 -1.28 55.15 -1.22Q55.33 -1.16 55.66 -1.11Q55.99 -1.06 56.52 -1.02Q57.29 -0.96 57.75 -0.76Q58.22 -0.55 58.43 -0.19Q58.64 0.17 58.64 0.68Q58.64 1.16 58.38 1.58Q58.12 2.01 57.56 2.28Q57.01 2.55 56.14 2.55ZM56.13 -1.75Q55.43 -1.75 54.94 -2.01Q54.45 -2.28 54.19 -2.75Q53.93 -3.21 53.93 -3.78Q53.93 -4.36 54.19 -4.81Q54.45 -5.27 54.94 -5.55Q55.44 -5.82 56.13 -5.82Q56.84 -5.82 57.33 -5.55Q57.82 -5.27 58.08 -4.81Q58.33 -4.36 58.33 -3.78Q58.33 -3.21 58.08 -2.75Q57.82 -2.28 57.33 -2.01Q56.84 -1.75 56.13 -1.75ZM56.13 -2.62Q56.69 -2.62 57 -2.91Q57.32 -3.2 57.32 -3.78Q57.32 -4.35 57 -4.64Q56.69 -4.93 56.13 -4.93Q55.6 -4.93 55.26 -4.64Q54.93 -4.35 54.93 -3.78Q54.93 -3.2 55.25 -2.91Q55.58 -2.62 56.13 -2.62ZM57.08 -4.82 56.81 -5.69H59.08V-4.94ZM65.36 0Q64.84 0 64.45 -0.16Q64.06 -0.33 63.85 -0.71Q63.65 -1.1 63.65 -1.76V-4.76H62.66V-5.69H63.65L63.78 -7.14H64.75V-5.69H66.33V-4.76H64.75V-1.75Q64.75 -1.28 64.94 -1.11Q65.14 -0.94 65.62 -0.94H66.3V0ZM70.12 0.13Q69.32 0.13 68.7 -0.24Q68.08 -0.61 67.73 -1.28Q67.38 -1.95 67.38 -2.84Q67.38 -3.74 67.73 -4.41Q68.08 -5.08 68.71 -5.45Q69.34 -5.82 70.13 -5.82Q70.94 -5.82 71.56 -5.45Q72.18 -5.08 72.53 -4.41Q72.88 -3.74 72.88 -2.84Q72.88 -1.95 72.53 -1.28Q72.17 -0.61 71.55 -0.24Q70.93 0.13 70.12 0.13ZM70.12 -0.81Q70.58 -0.81 70.95 -1.04Q71.32 -1.27 71.54 -1.72Q71.76 -2.17 71.76 -2.84Q71.76 -3.52 71.54 -3.97Q71.33 -4.42 70.96 -4.65Q70.59 -4.87 70.14 -4.87Q69.69 -4.87 69.31 -4.65Q68.94 -4.42 68.72 -3.97Q68.5 -3.52 68.5 -2.84Q68.5 -2.17 68.72 -1.72Q68.94 -1.27 69.3 -1.04Q69.67 -0.81 70.12 -0.81ZM76.73 0.13Q75.93 0.13 75.31 -0.24Q74.69 -0.61 74.34 -1.28Q73.99 -1.95 73.99 -2.84Q73.99 -3.74 74.34 -4.41Q74.7 -5.08 75.32 -5.45Q75.95 -5.82 76.75 -5.82Q77.55 -5.82 78.17 -5.45Q78.79 -5.08 79.14 -4.41Q79.49 -3.74 79.49 -2.84Q79.49 -1.95 79.14 -1.28Q78.78 -0.61 78.16 -0.24Q77.54 0.13 76.73 0.13ZM76.73 -0.81Q77.19 -0.81 77.56 -1.04Q77.93 -1.27 78.15 -1.72Q78.37 -2.17 78.37 -2.84Q78.37 -3.52 78.15 -3.97Q77.94 -4.42 77.57 -4.65Q77.21 -4.87 76.75 -4.87Q76.3 -4.87 75.93 -4.65Q75.55 -4.42 75.33 -3.97Q75.11 -3.52 75.11 -2.84Q75.11 -2.17 75.33 -1.72Q75.55 -1.27 75.91 -1.04Q76.28 -0.81 76.73 -0.81ZM80.81 0V-7.92H81.91V0ZM83.9 0.05Q83.59 0.05 83.39 -0.15Q83.18 -0.35 83.18 -0.64Q83.18 -0.94 83.39 -1.14Q83.59 -1.34 83.9 -1.34Q84.22 -1.34 84.42 -1.14Q84.62 -0.94 84.62 -0.64Q84.62 -0.35 84.42 -0.15Q84.22 0.05 83.9 0.05ZM87.71 0.13Q87.04 0.13 86.59 -0.11Q86.15 -0.35 85.93 -0.75Q85.71 -1.15 85.71 -1.62Q85.71 -2.17 85.99 -2.56Q86.27 -2.96 86.8 -3.17Q87.33 -3.38 88.06 -3.38H89.48Q89.48 -3.89 89.35 -4.23Q89.23 -4.57 88.95 -4.74Q88.67 -4.9 88.22 -4.9Q87.74 -4.9 87.41 -4.68Q87.07 -4.45 86.99 -4H85.89Q85.95 -4.58 86.28 -4.98Q86.6 -5.39 87.11 -5.6Q87.62 -5.82 88.22 -5.82Q89 -5.82 89.53 -5.54Q90.05 -5.27 90.32 -4.77Q90.58 -4.27 90.58 -3.58V0H89.62L89.53 -0.94Q89.42 -0.72 89.25 -0.52Q89.08 -0.33 88.85 -0.18Q88.63 -0.03 88.34 0.05Q88.05 0.13 87.71 0.13ZM87.91 -0.76Q88.25 -0.76 88.53 -0.91Q88.81 -1.05 89.02 -1.31Q89.23 -1.56 89.34 -1.87Q89.45 -2.19 89.46 -2.54V-2.6H88.17Q87.7 -2.6 87.41 -2.49Q87.12 -2.37 86.99 -2.16Q86.87 -1.95 86.87 -1.69Q86.87 -1.4 86.99 -1.2Q87.11 -0.99 87.35 -0.88Q87.58 -0.76 87.91 -0.76ZM94.47 0.13Q93.7 0.13 93.1 -0.25Q92.51 -0.64 92.18 -1.31Q91.85 -1.99 91.85 -2.84Q91.85 -3.71 92.18 -4.38Q92.52 -5.05 93.12 -5.43Q93.72 -5.82 94.51 -5.82Q95.15 -5.82 95.63 -5.56Q96.11 -5.31 96.39 -4.84V-7.92H97.49V0H96.5L96.4 -0.87Q96.23 -0.61 95.97 -0.38Q95.71 -0.15 95.34 -0.01Q94.97 0.13 94.47 0.13ZM94.67 -0.82Q95.19 -0.82 95.57 -1.07Q95.96 -1.32 96.17 -1.78Q96.38 -2.23 96.38 -2.84Q96.38 -3.46 96.17 -3.91Q95.96 -4.37 95.57 -4.61Q95.19 -4.86 94.67 -4.86Q94.18 -4.86 93.8 -4.61Q93.41 -4.37 93.19 -3.91Q92.97 -3.46 92.97 -2.85Q92.97 -2.23 93.19 -1.78Q93.41 -1.32 93.8 -1.07Q94.18 -0.82 94.67 -0.82ZM97.96 2.42V1.48H98.39Q98.79 1.48 98.96 1.32Q99.12 1.16 99.12 0.77V-5.69H100.22V0.79Q100.22 1.37 100.03 1.73Q99.83 2.08 99.46 2.25Q99.09 2.42 98.56 2.42ZM99.68 -6.69Q99.37 -6.69 99.16 -6.89Q98.96 -7.09 98.96 -7.39Q98.96 -7.69 99.16 -7.88Q99.37 -8.07 99.68 -8.07Q99.99 -8.07 100.2 -7.88Q100.4 -7.69 100.4 -7.39Q100.4 -7.09 100.2 -6.89Q99.99 -6.69 99.68 -6.69ZM101.88 0V-5.69H102.98V0ZM102.44 -6.69Q102.12 -6.69 101.92 -6.89Q101.71 -7.09 101.71 -7.39Q101.71 -7.69 101.92 -7.88Q102.12 -8.07 102.44 -8.07Q102.74 -8.07 102.95 -7.88Q103.16 -7.69 103.16 -7.39Q103.16 -7.09 102.95 -6.89Q102.74 -6.69 102.44 -6.69ZM107.06 0.13Q106.27 0.13 105.66 -0.24Q105.06 -0.61 104.71 -1.27Q104.37 -1.94 104.37 -2.83Q104.37 -3.72 104.71 -4.4Q105.05 -5.07 105.66 -5.44Q106.28 -5.82 107.08 -5.82Q107.91 -5.82 108.49 -5.45Q109.07 -5.08 109.37 -4.46Q109.68 -3.84 109.68 -3.09Q109.68 -2.98 109.68 -2.86Q109.68 -2.74 109.66 -2.59H105.18V-3.36H108.59Q108.56 -4.1 108.13 -4.5Q107.71 -4.91 107.07 -4.91Q106.63 -4.91 106.26 -4.7Q105.89 -4.49 105.67 -4.08Q105.45 -3.67 105.45 -3.05V-2.74Q105.45 -2.11 105.67 -1.67Q105.89 -1.23 106.25 -1.01Q106.62 -0.78 107.06 -0.78Q107.61 -0.78 107.94 -1Q108.26 -1.22 108.42 -1.61H109.52Q109.38 -1.11 109.05 -0.72Q108.71 -0.32 108.21 -0.1Q107.71 0.13 107.06 0.13ZM113.95 0.13Q113.46 0.13 113.09 -0.01Q112.73 -0.15 112.47 -0.37Q112.2 -0.6 112.04 -0.84L111.93 0H110.94V-7.92H112.04V-4.82Q112.31 -5.29 112.8 -5.55Q113.29 -5.82 113.93 -5.82Q114.72 -5.82 115.32 -5.44Q115.92 -5.05 116.25 -4.39Q116.58 -3.72 116.58 -2.86Q116.58 -2 116.25 -1.32Q115.92 -0.64 115.33 -0.26Q114.74 0.13 113.95 0.13ZM113.76 -0.82Q114.25 -0.82 114.63 -1.07Q115.02 -1.32 115.24 -1.77Q115.46 -2.23 115.46 -2.84Q115.46 -3.46 115.24 -3.91Q115.02 -4.37 114.63 -4.61Q114.25 -4.86 113.76 -4.86Q113.25 -4.86 112.86 -4.61Q112.47 -4.37 112.26 -3.91Q112.05 -3.46 112.05 -2.84Q112.05 -2.23 112.26 -1.77Q112.47 -1.32 112.86 -1.07Q113.25 -0.82 113.76 -0.82ZM117.9 0V-5.69H118.89L118.98 -4.65Q119.18 -5.03 119.49 -5.29Q119.8 -5.55 120.24 -5.68Q120.67 -5.82 121.2 -5.82V-4.66H120.66Q120.33 -4.66 120.03 -4.58Q119.74 -4.5 119.5 -4.3Q119.27 -4.11 119.14 -3.79Q119 -3.46 119 -2.96V0ZM124.78 0.13Q123.98 0.13 123.36 -0.24Q122.73 -0.61 122.38 -1.28Q122.03 -1.95 122.03 -2.84Q122.03 -3.74 122.39 -4.41Q122.74 -5.08 123.37 -5.45Q124 -5.82 124.79 -5.82Q125.6 -5.82 126.22 -5.45Q126.84 -5.08 127.19 -4.41Q127.54 -3.74 127.54 -2.84Q127.54 -1.95 127.18 -1.28Q126.83 -0.61 126.21 -0.24Q125.58 0.13 124.78 0.13ZM124.78 -0.81Q125.24 -0.81 125.61 -1.04Q125.98 -1.27 126.2 -1.72Q126.41 -2.17 126.41 -2.84Q126.41 -3.52 126.2 -3.97Q125.99 -4.42 125.62 -4.65Q125.25 -4.87 124.79 -4.87Q124.35 -4.87 123.97 -4.65Q123.6 -4.42 123.38 -3.97Q123.16 -3.52 123.16 -2.84Q123.16 -2.17 123.38 -1.72Q123.59 -1.27 123.96 -1.04Q124.33 -0.81 124.78 -0.81ZM131.18 0Q130.66 0 130.27 -0.16Q129.89 -0.33 129.68 -0.71Q129.47 -1.1 129.47 -1.76V-4.76H128.48V-5.69H129.47L129.61 -7.14H130.57V-5.69H132.15V-4.76H130.57V-1.75Q130.57 -1.28 130.77 -1.11Q130.96 -0.94 131.45 -0.94H132.13V0ZM135.94 0.13Q135.14 0.13 134.52 -0.24Q133.9 -0.61 133.55 -1.28Q133.2 -1.95 133.2 -2.84Q133.2 -3.74 133.55 -4.41Q133.91 -5.08 134.53 -5.45Q135.16 -5.82 135.96 -5.82Q136.77 -5.82 137.39 -5.45Q138 -5.08 138.35 -4.41Q138.7 -3.74 138.7 -2.84Q138.7 -1.95 138.35 -1.28Q137.99 -0.61 137.37 -0.24Q136.75 0.13 135.94 0.13ZM135.94 -0.81Q136.4 -0.81 136.77 -1.04Q137.14 -1.27 137.36 -1.72Q137.58 -2.17 137.58 -2.84Q137.58 -3.52 137.37 -3.97Q137.15 -4.42 136.79 -4.65Q136.42 -4.87 135.96 -4.87Q135.51 -4.87 135.14 -4.65Q134.77 -4.42 134.54 -3.97Q134.32 -3.52 134.32 -2.84Q134.32 -2.17 134.54 -1.72Q134.76 -1.27 135.13 -1.04Q135.49 -0.81 135.94 -0.81ZM142.35 0Q141.82 0 141.44 -0.16Q141.05 -0.33 140.84 -0.71Q140.64 -1.1 140.64 -1.76V-4.76H139.65V-5.69H140.64L140.77 -7.14H141.74V-5.69H143.32V-4.76H141.74V-1.75Q141.74 -1.28 141.93 -1.11Q142.13 -0.94 142.61 -0.94H143.29V0ZM146.72 0.13Q145.95 0.13 145.43 -0.11Q144.9 -0.34 144.62 -0.77Q144.34 -1.19 144.28 -1.75H145.39Q145.44 -1.48 145.59 -1.26Q145.75 -1.03 146.03 -0.9Q146.31 -0.76 146.72 -0.76Q147.07 -0.76 147.31 -0.87Q147.55 -0.97 147.68 -1.16Q147.8 -1.34 147.8 -1.58Q147.8 -1.9 147.65 -2.07Q147.5 -2.25 147.21 -2.35Q146.92 -2.44 146.5 -2.5Q146.05 -2.58 145.68 -2.69Q145.31 -2.81 145.03 -3Q144.76 -3.19 144.61 -3.48Q144.46 -3.77 144.46 -4.17Q144.46 -4.65 144.72 -5.02Q144.98 -5.4 145.46 -5.61Q145.93 -5.82 146.59 -5.82Q147.54 -5.82 148.1 -5.38Q148.66 -4.95 148.76 -4.16H147.7Q147.64 -4.52 147.35 -4.72Q147.06 -4.92 146.58 -4.92Q146.08 -4.92 145.82 -4.74Q145.56 -4.55 145.56 -4.24Q145.56 -4.02 145.68 -3.85Q145.81 -3.68 146.1 -3.56Q146.39 -3.44 146.85 -3.37Q147.49 -3.27 147.96 -3.1Q148.42 -2.93 148.67 -2.59Q148.92 -2.26 148.92 -1.66Q148.92 -1.1 148.64 -0.7Q148.37 -0.3 147.88 -0.08Q147.39 0.13 146.72 0.13ZM150.72 0.05Q150.4 0.05 150.2 -0.15Q150 -0.35 150 -0.64Q150 -0.94 150.2 -1.14Q150.4 -1.34 150.72 -1.34Q151.04 -1.34 151.23 -1.14Q151.43 -0.94 151.43 -0.64Q151.43 -0.35 151.23 -0.15Q151.04 0.05 150.72 0.05ZM155.25 0.13Q154.45 0.13 153.82 -0.24Q153.19 -0.62 152.84 -1.29Q152.48 -1.95 152.48 -2.83Q152.48 -3.73 152.84 -4.4Q153.19 -5.07 153.82 -5.44Q154.45 -5.82 155.25 -5.82Q156.27 -5.82 156.95 -5.28Q157.63 -4.75 157.82 -3.83H156.68Q156.57 -4.33 156.17 -4.6Q155.78 -4.88 155.24 -4.88Q154.78 -4.88 154.4 -4.64Q154.03 -4.41 153.82 -3.96Q153.61 -3.51 153.61 -2.84Q153.61 -2.35 153.73 -1.97Q153.85 -1.58 154.07 -1.32Q154.29 -1.07 154.59 -0.93Q154.89 -0.8 155.24 -0.8Q155.6 -0.8 155.9 -0.92Q156.19 -1.05 156.4 -1.29Q156.61 -1.53 156.68 -1.86H157.82Q157.64 -0.96 156.95 -0.41Q156.26 0.13 155.25 0.13ZM161.67 0.13Q160.87 0.13 160.25 -0.24Q159.63 -0.61 159.28 -1.28Q158.93 -1.95 158.93 -2.84Q158.93 -3.74 159.28 -4.41Q159.64 -5.08 160.26 -5.45Q160.89 -5.82 161.69 -5.82Q162.5 -5.82 163.11 -5.45Q163.73 -5.08 164.08 -4.41Q164.43 -3.74 164.43 -2.84Q164.43 -1.95 164.08 -1.28Q163.72 -0.61 163.1 -0.24Q162.48 0.13 161.67 0.13ZM161.67 -0.81Q162.13 -0.81 162.5 -1.04Q162.87 -1.27 163.09 -1.72Q163.31 -2.17 163.31 -2.84Q163.31 -3.52 163.1 -3.97Q162.88 -4.42 162.52 -4.65Q162.15 -4.87 161.69 -4.87Q161.24 -4.87 160.87 -4.65Q160.49 -4.42 160.27 -3.97Q160.05 -3.52 160.05 -2.84Q160.05 -2.17 160.27 -1.72Q160.49 -1.27 160.86 -1.04Q161.22 -0.81 161.67 -0.81ZM165.75 0V-5.69H166.74L166.81 -4.91Q167.07 -5.33 167.52 -5.58Q167.96 -5.82 168.49 -5.82Q168.9 -5.82 169.24 -5.71Q169.57 -5.59 169.83 -5.37Q170.08 -5.14 170.24 -4.8Q170.54 -5.29 171.03 -5.55Q171.52 -5.82 172.08 -5.82Q172.74 -5.82 173.21 -5.56Q173.68 -5.3 173.92 -4.78Q174.17 -4.27 174.17 -3.5V0H173.08V-3.39Q173.08 -4.13 172.77 -4.51Q172.45 -4.88 171.88 -4.88Q171.49 -4.88 171.18 -4.68Q170.87 -4.49 170.69 -4.1Q170.51 -3.72 170.51 -3.17V0H169.42V-3.39Q169.42 -4.13 169.1 -4.51Q168.78 -4.88 168.21 -4.88Q167.84 -4.88 167.53 -4.68Q167.22 -4.49 167.04 -4.1Q166.85 -3.72 166.85 -3.17V0ZM175.19 1.11 177.95 -8.46H179.02L176.27 1.11ZM180.1 2.42V-5.69H181.09L181.19 -4.83Q181.37 -5.1 181.63 -5.32Q181.89 -5.55 182.26 -5.68Q182.63 -5.82 183.11 -5.82Q183.9 -5.82 184.49 -5.43Q185.08 -5.04 185.41 -4.37Q185.74 -3.7 185.74 -2.83Q185.74 -1.98 185.4 -1.31Q185.07 -0.64 184.47 -0.25Q183.88 0.13 183.11 0.13Q182.45 0.13 181.96 -0.13Q181.47 -0.39 181.2 -0.85V2.42ZM182.92 -0.82Q183.41 -0.82 183.79 -1.07Q184.17 -1.32 184.4 -1.77Q184.62 -2.23 184.62 -2.84Q184.62 -3.46 184.4 -3.91Q184.17 -4.37 183.79 -4.61Q183.41 -4.86 182.92 -4.86Q182.4 -4.86 182.02 -4.61Q181.63 -4.37 181.42 -3.91Q181.21 -3.46 181.21 -2.84Q181.21 -2.23 181.42 -1.77Q181.63 -1.32 182.02 -1.07Q182.4 -0.82 182.92 -0.82ZM187.06 0V-5.69H188.05L188.14 -4.65Q188.34 -5.03 188.65 -5.29Q188.96 -5.55 189.39 -5.68Q189.82 -5.82 190.36 -5.82V-4.66H189.82Q189.49 -4.66 189.19 -4.58Q188.89 -4.5 188.66 -4.3Q188.43 -4.11 188.29 -3.79Q188.16 -3.46 188.16 -2.96V0ZM193.93 0.13Q193.14 0.13 192.51 -0.24Q191.89 -0.61 191.54 -1.28Q191.19 -1.95 191.19 -2.84Q191.19 -3.74 191.55 -4.41Q191.9 -5.08 192.53 -5.45Q193.15 -5.82 193.95 -5.82Q194.76 -5.82 195.38 -5.45Q196 -5.08 196.35 -4.41Q196.7 -3.74 196.7 -2.84Q196.7 -1.95 196.34 -1.28Q195.99 -0.61 195.36 -0.24Q194.74 0.13 193.93 0.13ZM193.93 -0.81Q194.39 -0.81 194.76 -1.04Q195.14 -1.27 195.35 -1.72Q195.57 -2.17 195.57 -2.84Q195.57 -3.52 195.36 -3.97Q195.15 -4.42 194.78 -4.65Q194.41 -4.87 193.95 -4.87Q193.5 -4.87 193.13 -4.65Q192.76 -4.42 192.54 -3.97Q192.32 -3.52 192.32 -2.84Q192.32 -2.17 192.53 -1.72Q192.75 -1.27 193.12 -1.04Q193.48 -0.81 193.93 -0.81ZM196.96 2.42V1.48H197.39Q197.79 1.48 197.96 1.32Q198.12 1.16 198.12 0.77V-5.69H199.22V0.79Q199.22 1.37 199.03 1.73Q198.83 2.08 198.46 2.25Q198.09 2.42 197.56 2.42ZM198.68 -6.69Q198.37 -6.69 198.16 -6.89Q197.96 -7.09 197.96 -7.39Q197.96 -7.69 198.16 -7.88Q198.37 -8.07 198.68 -8.07Q198.99 -8.07 199.2 -7.88Q199.4 -7.69 199.4 -7.39Q199.4 -7.09 199.2 -6.89Q198.99 -6.69 198.68 -6.69ZM203.29 0.13Q202.5 0.13 201.89 -0.24Q201.28 -0.61 200.94 -1.27Q200.6 -1.94 200.6 -2.83Q200.6 -3.72 200.94 -4.4Q201.28 -5.07 201.89 -5.44Q202.5 -5.82 203.31 -5.82Q204.14 -5.82 204.72 -5.45Q205.3 -5.08 205.6 -4.46Q205.91 -3.84 205.91 -3.09Q205.91 -2.98 205.9 -2.86Q205.9 -2.74 205.89 -2.59H201.4V-3.36H204.82Q204.79 -4.1 204.36 -4.5Q203.93 -4.91 203.29 -4.91Q202.86 -4.91 202.49 -4.7Q202.12 -4.49 201.9 -4.08Q201.67 -3.67 201.67 -3.05V-2.74Q201.67 -2.11 201.89 -1.67Q202.11 -1.23 202.48 -1.01Q202.84 -0.78 203.29 -0.78Q203.84 -0.78 204.17 -1Q204.49 -1.22 204.65 -1.61H205.75Q205.61 -1.11 205.27 -0.72Q204.94 -0.32 204.44 -0.1Q203.94 0.13 203.29 0.13ZM209.72 0.13Q208.92 0.13 208.29 -0.24Q207.67 -0.62 207.31 -1.29Q206.95 -1.95 206.95 -2.83Q206.95 -3.73 207.31 -4.4Q207.67 -5.07 208.29 -5.44Q208.92 -5.82 209.72 -5.82Q210.74 -5.82 211.42 -5.28Q212.1 -4.75 212.29 -3.83H211.15Q211.04 -4.33 210.64 -4.6Q210.25 -4.88 209.71 -4.88Q209.25 -4.88 208.88 -4.64Q208.51 -4.41 208.29 -3.96Q208.08 -3.51 208.08 -2.84Q208.08 -2.35 208.2 -1.97Q208.32 -1.58 208.54 -1.32Q208.76 -1.07 209.06 -0.93Q209.36 -0.8 209.71 -0.8Q210.08 -0.8 210.37 -0.92Q210.67 -1.05 210.87 -1.29Q211.08 -1.53 211.15 -1.86H212.29Q212.11 -0.96 211.42 -0.41Q210.73 0.13 209.72 0.13ZM215.94 0Q215.41 0 215.03 -0.16Q214.64 -0.33 214.43 -0.71Q214.23 -1.1 214.23 -1.76V-4.76H213.24V-5.69H214.23L214.36 -7.14H215.33V-5.69H216.91V-4.76H215.33V-1.75Q215.33 -1.28 215.52 -1.11Q215.72 -0.94 216.2 -0.94H216.88V0ZM218.21 -2.88V-3.81H222.65V-2.88ZM226.36 0.13Q225.59 0.13 225.07 -0.11Q224.54 -0.34 224.26 -0.77Q223.98 -1.19 223.92 -1.75H225.03Q225.08 -1.48 225.23 -1.26Q225.39 -1.03 225.67 -0.9Q225.95 -0.76 226.36 -0.76Q226.71 -0.76 226.95 -0.87Q227.19 -0.97 227.32 -1.16Q227.44 -1.34 227.44 -1.58Q227.44 -1.9 227.29 -2.07Q227.14 -2.25 226.85 -2.35Q226.56 -2.44 226.14 -2.5Q225.69 -2.58 225.32 -2.69Q224.95 -2.81 224.67 -3Q224.4 -3.19 224.25 -3.48Q224.1 -3.77 224.1 -4.17Q224.1 -4.65 224.36 -5.02Q224.62 -5.4 225.1 -5.61Q225.57 -5.82 226.23 -5.82Q227.18 -5.82 227.74 -5.38Q228.3 -4.95 228.4 -4.16H227.34Q227.28 -4.52 226.99 -4.72Q226.7 -4.92 226.22 -4.92Q225.72 -4.92 225.46 -4.74Q225.2 -4.55 225.2 -4.24Q225.2 -4.02 225.32 -3.85Q225.45 -3.68 225.74 -3.56Q226.03 -3.44 226.49 -3.37Q227.13 -3.27 227.6 -3.1Q228.06 -2.93 228.31 -2.59Q228.56 -2.26 228.56 -1.66Q228.56 -1.1 228.28 -0.7Q228.01 -0.3 227.52 -0.08Q227.03 0.13 226.36 0.13ZM232.45 0.13Q231.65 0.13 231.02 -0.24Q230.39 -0.62 230.04 -1.29Q229.68 -1.95 229.68 -2.83Q229.68 -3.73 230.04 -4.4Q230.39 -5.07 231.02 -5.44Q231.65 -5.82 232.45 -5.82Q233.46 -5.82 234.15 -5.28Q234.83 -4.75 235.02 -3.83H233.88Q233.77 -4.33 233.37 -4.6Q232.97 -4.88 232.44 -4.88Q231.97 -4.88 231.6 -4.64Q231.23 -4.41 231.02 -3.96Q230.8 -3.51 230.8 -2.84Q230.8 -2.35 230.93 -1.97Q231.05 -1.58 231.27 -1.32Q231.49 -1.07 231.79 -0.93Q232.09 -0.8 232.44 -0.8Q232.8 -0.8 233.1 -0.92Q233.39 -1.05 233.6 -1.29Q233.8 -1.53 233.88 -1.86H235.02Q234.84 -0.96 234.15 -0.41Q233.46 0.13 232.45 0.13ZM236.34 0V-7.92H237.44V-4.79Q237.72 -5.27 238.21 -5.54Q238.69 -5.82 239.28 -5.82Q239.95 -5.82 240.42 -5.56Q240.89 -5.3 241.14 -4.78Q241.38 -4.26 241.38 -3.47V0H240.29V-3.35Q240.29 -4.11 239.95 -4.5Q239.61 -4.88 238.98 -4.88Q238.56 -4.88 238.21 -4.68Q237.86 -4.48 237.65 -4.09Q237.44 -3.7 237.44 -3.14V0ZM245.35 0.13Q244.55 0.13 243.95 -0.24Q243.34 -0.61 242.99 -1.27Q242.65 -1.94 242.65 -2.83Q242.65 -3.72 242.99 -4.4Q243.33 -5.07 243.94 -5.44Q244.56 -5.82 245.36 -5.82Q246.19 -5.82 246.77 -5.45Q247.35 -5.08 247.65 -4.46Q247.96 -3.84 247.96 -3.09Q247.96 -2.98 247.96 -2.86Q247.96 -2.74 247.94 -2.59H243.46V-3.36H246.87Q246.84 -4.1 246.42 -4.5Q245.99 -4.91 245.35 -4.91Q244.91 -4.91 244.54 -4.7Q244.17 -4.49 243.95 -4.08Q243.73 -3.67 243.73 -3.05V-2.74Q243.73 -2.11 243.95 -1.67Q244.17 -1.23 244.53 -1.01Q244.9 -0.78 245.34 -0.78Q245.89 -0.78 246.22 -1Q246.54 -1.22 246.7 -1.61H247.8Q247.66 -1.11 247.33 -0.72Q246.99 -0.32 246.49 -0.1Q245.99 0.13 245.35 0.13ZM251.63 0.13Q250.86 0.13 250.26 -0.25Q249.67 -0.64 249.34 -1.31Q249.01 -1.99 249.01 -2.84Q249.01 -3.71 249.34 -4.38Q249.67 -5.05 250.28 -5.43Q250.88 -5.82 251.67 -5.82Q252.31 -5.82 252.79 -5.56Q253.27 -5.31 253.55 -4.84V-7.92H254.65V0H253.66L253.55 -0.87Q253.39 -0.61 253.13 -0.38Q252.86 -0.15 252.49 -0.01Q252.12 0.13 251.63 0.13ZM251.83 -0.82Q252.35 -0.82 252.73 -1.07Q253.12 -1.32 253.33 -1.78Q253.54 -2.23 253.54 -2.84Q253.54 -3.46 253.33 -3.91Q253.12 -4.37 252.73 -4.61Q252.34 -4.86 251.83 -4.86Q251.34 -4.86 250.95 -4.61Q250.57 -4.37 250.35 -3.91Q250.13 -3.46 250.13 -2.85Q250.13 -2.23 250.35 -1.78Q250.57 -1.32 250.95 -1.07Q251.34 -0.82 251.83 -0.82ZM258.25 0.13Q257.6 0.13 257.12 -0.12Q256.65 -0.37 256.39 -0.88Q256.13 -1.4 256.13 -2.16V-5.69H257.23V-2.29Q257.23 -1.54 257.58 -1.17Q257.92 -0.8 258.55 -0.8Q258.96 -0.8 259.3 -1Q259.63 -1.19 259.83 -1.56Q260.03 -1.94 260.03 -2.48V-5.69H261.13V0H260.15L260.08 -0.92Q259.84 -0.43 259.36 -0.15Q258.88 0.13 258.25 0.13ZM262.66 0V-7.92H263.76V0ZM267.77 0.13Q266.98 0.13 266.37 -0.24Q265.77 -0.61 265.42 -1.27Q265.08 -1.94 265.08 -2.83Q265.08 -3.72 265.42 -4.4Q265.76 -5.07 266.37 -5.44Q266.99 -5.82 267.79 -5.82Q268.62 -5.82 269.2 -5.45Q269.78 -5.08 270.08 -4.46Q270.39 -3.84 270.39 -3.09Q270.39 -2.98 270.39 -2.86Q270.39 -2.74 270.37 -2.59H265.89V-3.36H269.3Q269.27 -4.1 268.84 -4.5Q268.42 -4.91 267.78 -4.91Q267.34 -4.91 266.97 -4.7Q266.6 -4.49 266.38 -4.08Q266.16 -3.67 266.16 -3.05V-2.74Q266.16 -2.11 266.38 -1.67Q266.6 -1.23 266.96 -1.01Q267.33 -0.78 267.77 -0.78Q268.32 -0.78 268.65 -1Q268.97 -1.22 269.13 -1.61H270.23Q270.09 -1.11 269.76 -0.72Q269.42 -0.32 268.92 -0.1Q268.42 0.13 267.77 0.13ZM271.65 0V-5.69H272.64L272.73 -4.65Q272.93 -5.03 273.24 -5.29Q273.55 -5.55 273.98 -5.68Q274.41 -5.82 274.95 -5.82V-4.66H274.41Q274.08 -4.66 273.78 -4.58Q273.48 -4.5 273.25 -4.3Q273.02 -4.11 272.88 -3.79Q272.75 -3.46 272.75 -2.96V0Z";
  var WM_PATH_W = 275.23;
  var WM_LOGO_SRC = 'data:image/svg+xml;base64,' + (typeof btoa === 'function' ? btoa('<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 680 680"><circle cx="340" cy="340" r="300" fill="#0052cc"/><g fill="none" stroke="#fff" stroke-width="46"><path d="M242 570A250 250 0 0 1 234 113"/><path d="M234 113A250 250 0 0 1 446 113"/><path d="M446 113A250 250 0 0 1 438 570"/></g><line x1="113" y1="354" x2="567" y2="354" stroke="#fff" stroke-width="42" stroke-linecap="round"/></svg>') : '');

  /* ── Colours: the theme's tokens, read when a drawing is made ── */
  var TOKENS = ['text', 'muted', 'border', 'panel', 'bg', 'card-bg', 'input-bg', 'line-a', 'gold', 'negative',
    'negative-em', 'warning-text', 'warning-bg', 'chart-grid', 'chart-text', 'accent', 'accent-strong', 'text-inv', 'bg-subtle'];
  function palette() {
    var cs = global.getComputedStyle(document.body), C = {};
    TOKENS.forEach(function (t) { C[t] = (cs.getPropertyValue('--' + t) || '').trim() || '#888'; });
    C.dark = !document.body.classList.contains('light');
    return C;
  }

  /* ── Measuring text, so a long name is cut to fit ── */
  var mctx = null;
  function measure(s, size, weight, mono) {
    if (!mctx) { try { mctx = document.createElement('canvas').getContext('2d'); } catch (e) { mctx = null; } }
    if (!mctx) return String(s).length * size * (mono ? 0.6 : 0.52);
    mctx.font = (weight || 400) + ' ' + size + 'px ' + (mono ? MONO : SANS);
    return mctx.measureText(String(s)).width;
  }
  function fit(s, max, size, weight, mono) {
    s = String(s == null ? '' : s);
    if (max <= 0) return '';
    if (measure(s, size, weight, mono) <= max) return s;
    var lo = 0, hi = s.length;
    while (lo < hi) {
      var mid = (lo + hi + 1) >> 1;
      if (measure(s.slice(0, mid) + '…', size, weight, mono) <= max) lo = mid; else hi = mid - 1;
    }
    return lo ? s.slice(0, lo).replace(/\s+$/, '') + '…' : '';
  }
  /* Text over up to n lines of max pixels: whole words to a line, a word too
     long for a line broken where it must, and only what is left over the last
     line cut with an ellipsis. */
  function wrapLines(s, max, size, weight, n, mono) {
    s = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
    n = n || 2;
    if (!s || max <= 0) return [''];
    if (measure(s, size, weight, mono) <= max) return [s];
    var words = s.split(' '), lines = [], cur = '', i = 0;
    while (i < words.length) {
      if (lines.length === n - 1) {
        lines.push(fit((cur ? cur + ' ' : '') + words.slice(i).join(' '), max, size, weight, mono));
        return lines;
      }
      var w = words[i], t = cur ? cur + ' ' + w : w;
      if (measure(t, size, weight, mono) <= max) { cur = t; i++; continue; }
      if (cur) { lines.push(cur); cur = ''; continue; }
      // One word wider than a line: break it where it must.
      var lo = 1, hi = w.length;
      while (lo < hi) { var mid = (lo + hi + 1) >> 1; if (measure(w.slice(0, mid), size, weight, mono) <= max) lo = mid; else hi = mid - 1; }
      lines.push(w.slice(0, lo));
      words[i] = w.slice(lo);
    }
    if (cur) lines.push(cur);
    return lines.length ? lines : [''];
  }

  /* ── A scene ── */
  function Scene(w, h) { this.w = w; this.h = h; this.items = []; }
  Scene.prototype.add = function (o) { this.items.push(o); return o; };
  function r2(x) { return Math.round(x * 100) / 100; }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  // One shape as SVG. Page-only attributes (data-k, the hit areas) ride on
  // the shape and are dropped from an export.
  function itemSvg(o, page) {
    var a = '';
    if (page && o.k != null) a += ' data-k="' + esc(o.k) + '"';
    if (page && o.cls) a += ' class="' + o.cls + '"';
    var paint = (o.fill != null ? ' fill="' + o.fill + '"' : ' fill="none"') +
      (o.stroke ? ' stroke="' + o.stroke + '" stroke-width="' + (o.sw || 1) + '"' : '') +
      (o.dash ? ' stroke-dasharray="' + o.dash + '"' : '') +
      (o.op != null && o.op !== 1 ? ' opacity="' + o.op + '"' : '') +
      (o.cap ? ' stroke-linecap="' + o.cap + '"' : '') + (o.join ? ' stroke-linejoin="' + o.join + '"' : '');
    switch (o.t) {
      case 'rect':
        return '<rect x="' + r2(o.x) + '" y="' + r2(o.y) + '" width="' + r2(Math.max(0, o.w)) + '" height="' + r2(Math.max(0, o.h)) + '"' +
          (o.rx ? ' rx="' + o.rx + '"' : '') + paint + a + '/>';
      case 'line':
        return '<line x1="' + r2(o.x1) + '" y1="' + r2(o.y1) + '" x2="' + r2(o.x2) + '" y2="' + r2(o.y2) + '"' + paint + a + '/>';
      case 'path':
        return '<path d="' + o.d + '"' + (o.tx || o.ty ? ' transform="translate(' + r2(o.tx || 0) + ' ' + r2(o.ty || 0) + ')"' : '') + paint + a + '/>';
      case 'poly':
        return '<polygon points="' + o.pts.map(function (p) { return r2(p[0]) + ',' + r2(p[1]); }).join(' ') + '"' + paint + a + '/>';
      case 'circle':
        return '<circle cx="' + r2(o.cx) + '" cy="' + r2(o.cy) + '" r="' + o.r + '"' + paint + a + '/>';
      case 'image':
        return '<image href="' + o.src + '" x="' + r2(o.x) + '" y="' + r2(o.y) + '" width="' + o.w + '" height="' + o.h + '"' + (o.op != null ? ' opacity="' + o.op + '"' : '') + '/>';
      case 'text':
        return '<text x="' + r2(o.x) + '" y="' + r2(o.y) + '"' + (o.anchor && o.anchor !== 'start' ? ' text-anchor="' + o.anchor + '"' : '') +
          ' font-family="' + (o.mono ? MONO : SANS).replace(/"/g, '&quot;') + '" font-size="' + o.size + '"' +
          (o.weight && o.weight !== 400 ? ' font-weight="' + o.weight + '"' : '') + ' fill="' + o.fill + '"' +
          (o.op != null && o.op !== 1 ? ' opacity="' + o.op + '"' : '') + (o.halo ? ' stroke="' + o.halo + '" stroke-width="3" paint-order="stroke" stroke-linejoin="round"' : '') + a + '>' + esc(o.s) + '</text>';
    }
    return '';
  }
  /* The scene as SVG. On the page, opts.layers groups the shapes by layer so
     the script can hold the timescale and the names in view as the chart
     scrolls; opts.id and opts.cls name the element. */
  function toSvg(scene, opts) {
    opts = opts || {};
    var page = !!opts.page, groups = {}, order = [];
    scene.items.forEach(function (o) {
      if (!page && o.hit) return;
      var L = opts.layers ? (o.layer || 'body') : 'body';
      if (!groups[L]) { groups[L] = []; order.push(L); }
      groups[L].push(itemSvg(o, page));
    });
    var LAYERS = ['body', 'labels', 'scale', 'corner'];
    order.sort(function (a, b) { return LAYERS.indexOf(a) - LAYERS.indexOf(b); });
    var body = order.map(function (L) {
      return opts.layers ? '<g class="ly-' + L + '">' + groups[L].join('') + '</g>' : groups[L].join('');
    }).join('');
    var w = opts.width || scene.w, h = opts.height || scene.h;
    return '<svg xmlns="http://www.w3.org/2000/svg"' + (opts.id ? ' id="' + opts.id + '"' : '') + (opts.cls ? ' class="' + opts.cls + '"' : '') +
      ' width="' + r2(w) + '" height="' + r2(h) + '" viewBox="0 0 ' + r2(scene.w) + ' ' + r2(scene.h) + '"' +
      (opts.role ? ' role="img" aria-label="' + esc(opts.role) + '"' : '') + '>' + body + '</svg>';
  }
  // The scene onto a canvas at scale k (2 for a sharp PNG).
  function toCanvas(scene, k, images) {
    var c = document.createElement('canvas');
    c.width = Math.round(scene.w * k); c.height = Math.round(scene.h * k);
    var g = c.getContext('2d');
    g.scale(k, k);
    g.lineJoin = 'round';
    scene.items.forEach(function (o) {
      if (o.hit) return;
      g.save();
      g.globalAlpha = o.op != null ? o.op : 1;
      if (o.dash) g.setLineDash(String(o.dash).split(/[ ,]+/).map(Number)); else g.setLineDash([]);
      g.lineCap = o.cap || 'butt';
      g.lineJoin = o.join || 'miter';
      var fill = o.fill != null && o.fill !== 'none' && o.fill !== 'transparent', stroke = !!o.stroke;
      if (o.stroke) { g.strokeStyle = o.stroke; g.lineWidth = o.sw || 1; }
      if (fill) g.fillStyle = o.fill;
      if (o.t === 'rect') {
        g.beginPath();
        if (o.rx && g.roundRect) g.roundRect(o.x, o.y, Math.max(0, o.w), Math.max(0, o.h), o.rx); else g.rect(o.x, o.y, Math.max(0, o.w), Math.max(0, o.h));
        if (fill) g.fill(); if (stroke) g.stroke();
      } else if (o.t === 'line') {
        g.beginPath(); g.moveTo(o.x1, o.y1); g.lineTo(o.x2, o.y2); g.stroke();
      } else if (o.t === 'path') {
        g.translate(o.tx || 0, o.ty || 0);
        var p = new Path2D(o.d);
        if (fill) g.fill(p); if (stroke) g.stroke(p);
      } else if (o.t === 'poly') {
        g.beginPath();
        o.pts.forEach(function (pt, i) { if (i) g.lineTo(pt[0], pt[1]); else g.moveTo(pt[0], pt[1]); });
        g.closePath();
        if (fill) g.fill(); if (stroke) g.stroke();
      } else if (o.t === 'circle') {
        g.beginPath(); g.arc(o.cx, o.cy, o.r, 0, Math.PI * 2);
        if (fill) g.fill(); if (stroke) g.stroke();
      } else if (o.t === 'image') {
        var img = images && images[o.src];
        if (img) g.drawImage(img, o.x, o.y, o.w, o.h);
      } else if (o.t === 'text') {
        g.font = (o.weight || 400) + ' ' + o.size + 'px ' + (o.mono ? MONO : SANS);
        g.textAlign = o.anchor === 'middle' ? 'center' : o.anchor === 'end' ? 'right' : 'left';
        g.textBaseline = 'alphabetic';
        if (o.halo) { g.setLineDash([]); g.strokeStyle = o.halo; g.lineWidth = 3; g.lineJoin = 'round'; g.strokeText(o.s, o.x, o.y); }
        g.fillStyle = o.fill; g.fillText(o.s, o.x, o.y);
      }
      g.restore();
    });
    return c;
  }

  /* ── Time on the chart ── */
  var GRAN = {
    day:   { ppd: 26, min: 10, unit: 'day',   per: 1 },
    week:  { ppd: 7,  min: 2.4, unit: 'week',  per: 7 },
    month: { ppd: 2.2, min: 0.7, unit: 'month', per: 30.4375 }
  };
  function ymd(d) { return PS.ymd(d); }
  function monday(d) { var w = ymd(d).w; return d - ((w + 6) % 7); }
  function monthStart(d) { var p = ymd(d); return PS.dayOf(p.y, p.m, 1); }
  function nextMonth(d) { var p = ymd(d); return p.m === 12 ? PS.dayOf(p.y + 1, 1, 1) : PS.dayOf(p.y, p.m + 1, 1); }
  function yearStart(d) { return PS.dayOf(ymd(d).y, 1, 1); }
  // A count of days in the reader's unit, for labels: "12", "1.7", "0.4".
  function inUnit(days, gran) {
    var v = days / GRAN[gran].per;
    if (gran === 'day') return String(Math.round(v));
    var a = Math.abs(v), s = a >= 10 ? v.toFixed(0) : v.toFixed(1);
    return s.replace(/\.0$/, '');
  }
  function unitWord(gran, n) {
    var u = GRAN[gran].unit;
    return n === 1 ? u : u + 's';
  }
  function unitShort(gran) { return gran === 'day' ? 'd' : gran === 'week' ? 'wk' : 'mo'; }
  /* A length of time and a point in time are written apart: a duration is a
     count with its unit after it (4d, 1.5wk), a time is the day, week or
     month it falls on, counted from the start, with the letter first (D4 is
     4 days after D0, the first day). */
  function durTag(days, gran) { return inUnit(days, gran) + unitShort(gran); }
  function dayTag(days, gran) { return (gran === 'week' ? 'W' : gran === 'month' ? 'M' : 'D') + inUnit(days, gran); }
  // A link's type and lag as a diagram labels it: SS, FF+2d, +3d (finish to start with a lag).
  function linkTag(type, lag, gran) {
    var s = type === 'FS' ? '' : type;
    if (lag) s += (lag > 0 ? '+' : '-') + durTag(Math.abs(lag), gran || 'day');
    return s;
  }
  /* Where a bar dragged on the Gantt chart lands: the nearest line of the
     scale it is drawn in (a day, a Monday, the 1st of a month). v is a day
     boundary, possibly fractional. */
  function snap(v, gran) {
    if (gran === 'week') { var m = monday(Math.floor(v)); return v - m < 3.5 ? m : m + 7; }
    if (gran === 'month') { var a = monthStart(Math.floor(v)), b = nextMonth(a); return v - a < (b - a) / 2 ? a : b; }
    return Math.round(v);
  }
  // The first line of the scale after day d.
  function gridAfter(d, gran) {
    if (gran === 'week') return monday(d) + 7;
    if (gran === 'month') return nextMonth(d);
    return d + 1;
  }

  /* The rows the chart shows: every row whose phases are all open. */
  function visibleRows(S, project) {
    var out = [], rows = project.rows, hideUnder = -1;
    for (var i = 0; i < rows.length; i++) {
      var lv = S.rows[i].level;
      if (hideUnder >= 0 && lv > hideUnder) continue;
      hideUnder = -1;
      out.push(i);
      if (S.rows[i].isParent && rows[i].col) hideUnder = lv;
    }
    return out;
  }

  /* The span of days the chart covers, padded and squared to its units. */
  function chartRange(S, project, gran) {
    var lo = S.start, hi = S.finish;
    S.acts.forEach(function (k) {
      var x = S.rows[k];
      if (x.tf > 0) hi = Math.max(hi, x.ef + x.tf);
      if (x.deadline != null) { hi = Math.max(hi, x.deadline + 2); lo = Math.min(lo, x.deadline); }
    });
    if (gran === 'day') { lo = monday(lo - 1); hi = monday(hi + 6) + 7; }
    else if (gran === 'week') { lo = monday(lo - 7); hi = monday(hi + 13) + 7; }
    else { lo = monthStart(lo - 1); hi = nextMonth(nextMonth(hi)); }
    if (hi - lo < 14) hi = lo + 14;
    return { t0: lo, t1: hi };
  }

  /* ══ The Gantt chart ════════════════════════════════════════════════════
     view: { gran, ppd, labelW, links, float, res, actual, page, today, tags }
     res: false leaves out what the resources add (their names beside the
     bars come in tags; a conflict's dashed ring is drawn unless res is false).
     actual: each bar (a phase's, a milestone's diamond) is drawn hollow, the
     plan, and filled from its start as far as its % complete. */
  function gantt(S, project, view, C) {
    var gran = view.gran || 'day', G = GRAN[gran];
    var vis = visibleRows(S, project);
    var R = S.rows, rowH = 26, headH = 46, labelW = view.labelW || 290;
    var rg = chartRange(S, project, gran), t0 = rg.t0, t1 = rg.t1;
    var ppd = view.ppd || G.ppd;
    // On the page the plot always reaches the stage's right edge: more days, never blank space.
    if (view.fillW && (t1 - t0) * ppd < view.fillW) t1 = t0 + Math.ceil(view.fillW / ppd);
    var plotW = (t1 - t0) * ppd;
    var W = labelW + plotW + 1, H = headH + Math.max(vis.length, 1) * rowH + 8;
    var sc = new Scene(W, H);
    function X(d) { return labelW + (d - t0) * ppd; }
    var yOf = {};
    vis.forEach(function (k, i) { yOf[k] = headH + i * rowH; });
    var bodyBottom = headH + vis.length * rowH;

    // The plot's ground: stripes, weekends, unit lines.
    sc.add({ t: 'rect', x: 0, y: 0, w: W, h: H, fill: C.panel, layer: 'body' });
    vis.forEach(function (k, i) {
      if (R[k].isParent) sc.add({ t: 'rect', x: labelW, y: yOf[k], w: plotW, h: rowH, fill: C['input-bg'], layer: 'body' });
      else if (i % 2) sc.add({ t: 'rect', x: labelW, y: yOf[k], w: plotW, h: rowH, fill: C['bg-subtle'], op: 0.55, layer: 'body' });
    });
    var d;
    if (gran === 'day' && ppd >= 6) {
      for (d = t0; d < t1; d++) {
        var w = ymd(d).w;
        if (w === 0 || w === 6) sc.add({ t: 'rect', x: X(d), y: headH, w: ppd, h: bodyBottom - headH, fill: C['input-bg'], layer: 'body' });
      }
    }
    // Ticks: the lower tier (days, weeks or months) and the upper (months or years).
    var lower = [], upper = [];
    if (gran === 'day') {
      for (d = t0; d < t1; d++) lower.push(d);
      for (d = monthStart(t0); d < t1; d = nextMonth(d)) upper.push(d);
    } else if (gran === 'week') {
      for (d = monday(t0); d < t1; d += 7) lower.push(d);
      for (d = monthStart(t0); d < t1; d = nextMonth(d)) upper.push(d);
    } else {
      for (d = monthStart(t0); d < t1; d = nextMonth(d)) lower.push(d);
      for (d = yearStart(t0); d < t1; d = PS.dayOf(ymd(d).y + 1, 1, 1)) upper.push(d);
    }
    var lowerStep = gran === 'day' ? (ppd >= 18 ? 1 : ppd >= 9 ? 7 : 14) : 1;
    lower.forEach(function (d0) {
      if (d0 < t0) return;
      if (gran === 'day' && lowerStep > 1 && ymd(d0).w !== 1) return;
      sc.add({ t: 'line', x1: X(d0), y1: headH, x2: X(d0), y2: bodyBottom, stroke: C['chart-grid'], sw: 1, op: gran === 'day' && ymd(d0).w !== 1 ? 0.45 : 0.9, layer: 'body' });
    });
    upper.forEach(function (d0) {
      if (d0 <= t0) return;
      sc.add({ t: 'line', x1: X(d0), y1: headH, x2: X(d0), y2: bodyBottom, stroke: C['chart-text'], sw: 1, op: 0.35, layer: 'body' });
    });
    // Today, when it falls on the chart.
    var td = view.today != null ? view.today : PS.today();
    if (td >= t0 && td <= t1) {
      sc.add({ t: 'line', x1: X(td), y1: headH, x2: X(td), y2: bodyBottom, stroke: C.accent, sw: 1.5, dash: '4 3', layer: 'body' });
    }

    // Links, under the bars. On the page each also gets a wide, unseen line to
    // point at, laid over the rows' own hit areas so a link can be picked.
    var linkHits = [];
    if (view.links) {
      S.links.forEach(function (e) {
        var a = e.a, b = e.b;
        var ya = yOf[topVisible(S, project, a, yOf)], yb = yOf[topVisible(S, project, b, yOf)];
        if (ya == null || yb == null) return;
        var P = R[a], Q = R[b];
        var fromEnd = e.type === 'FS' || e.type === 'FF', toEnd = e.type === 'FF' || e.type === 'SF';
        var xa = X(fromEnd ? P.ef : P.es), xb = X(toEnd ? Q.ef : Q.es);
        if (P.D === 0) xa = X(P.es) + (fromEnd ? 6 : -6);
        if (Q.D === 0) xb = X(Q.es) + (toEnd ? 6 : -6);
        var ca = ya + rowH / 2, cb = yb + rowH / 2;
        if (ya === yb) return;
        var col = e.critical ? C.gold : C['chart-text'], op = e.critical ? 0.95 : 0.55;
        var dir = cb > ca ? 1 : -1, pts;
        var out = fromEnd ? xa + 8 : xa - 8;
        if (!toEnd) {
          if ((fromEnd && xb - 4 >= out) || (!fromEnd && xb - 4 >= out)) {
            var vx = fromEnd ? out : Math.min(out, xb - 8);
            pts = [[xa, ca], [vx, ca], [vx, cb], [xb - 1, cb]];
          } else {
            var mid = cb - dir * rowH / 2;
            pts = [[xa, ca], [out, ca], [out, mid], [xb - 9, mid], [xb - 9, cb], [xb - 1, cb]];
          }
        } else {
          var rx = Math.max(out, xb + 9);
          if (!fromEnd) { var mid2 = cb - dir * rowH / 2; pts = [[xa, ca], [out, ca], [out, mid2], [rx, mid2], [rx, cb], [xb + 1, cb]]; }
          else pts = [[xa, ca], [rx, ca], [rx, cb], [xb + 1, cb]];
        }
        var dPath = 'M' + pts.map(function (p) { return r2(p[0]) + ' ' + r2(p[1]); }).join('L');
        sc.add({ t: 'path', d: dPath, stroke: col, sw: e.critical ? 1.6 : 1.1, op: op, join: 'round', layer: 'body' });
        if (view.page) linkHits.push({ t: 'path', d: dPath, stroke: 'transparent', sw: 8, hit: true, cls: 'g-lhit', k: 'l' + e.src, layer: 'body' });
        var hx = pts[pts.length - 1][0], left = toEnd;
        sc.add({ t: 'poly', pts: left ? [[hx, cb], [hx + 6, cb - 3.5], [hx + 6, cb + 3.5]] : [[hx, cb], [hx - 6, cb - 3.5], [hx - 6, cb + 3.5]], fill: col, op: op, layer: 'body' });
      });
    }

    // Bars.
    vis.forEach(function (k) {
      var x = R[k], y = yOf[k], cy = y + rowH / 2;
      if (x.es == null) return;
      var done = Math.max(0, Math.min(1, (x.pct || 0) / 100));
      if (x.isParent) {
        var x0 = X(x.es), x1 = X(x.ef), col = x.critical ? C.gold : C.text;
        if (view.actual) {
          sc.add({ t: 'rect', x: x0 + 0.6, y: cy - 3.4, w: Math.max(x1 - x0 - 1.2, 1), h: 4.8, fill: C.panel, stroke: col, sw: 1.2, op: 0.9, layer: 'body', k: k });
          if (done > 0) sc.add({ t: 'rect', x: x0, y: cy - 4, w: Math.max((x1 - x0) * done, 1.5), h: 6, fill: col, op: 0.85, layer: 'body' });
        } else
        sc.add({ t: 'rect', x: x0, y: cy - 4, w: Math.max(x1 - x0, 2), h: 6, fill: col, op: 0.85, layer: 'body', k: k });
        sc.add({ t: 'poly', pts: [[x0, cy + 2], [x0 + 6, cy + 2], [x0, cy + 8]], fill: col, op: 0.85, layer: 'body' });
        sc.add({ t: 'poly', pts: [[x1, cy + 2], [x1 - 6, cy + 2], [x1, cy + 8]], fill: col, op: 0.85, layer: 'body' });
        return;
      }
      var fill = x.critical ? C.gold : C['line-a'];
      if (x.D === 0) {
        var mx = X(x.es), r = 7, mcol = x.late ? C.negative : fill;
        if (view.actual) {
          // Hollow, filled from the left as far as its % complete: whole once it is reached.
          sc.add({ t: 'poly', pts: [[mx, cy - r + 1], [mx + r - 1, cy], [mx, cy + r - 1], [mx - r + 1, cy]], fill: C.panel, stroke: mcol, sw: 1.6, layer: 'body', k: k });
          if (done > 0) sc.add({ t: 'poly', pts: diamondPart(mx, cy, r, done), fill: mcol, layer: 'body' });
        } else
        sc.add({ t: 'poly', pts: [[mx, cy - r], [mx + r, cy], [mx, cy + r], [mx - r, cy]], fill: mcol, stroke: C.panel, sw: 1, layer: 'body', k: k });
      } else {
        var bx0 = X(x.es), bx1 = X(x.ef), bw = Math.max(bx1 - bx0, 2);
        if (view.actual) {
          // The plan hollow; % complete the solid part from its start.
          sc.add({ t: 'rect', x: bx0 + 0.75, y: cy - 6.25, w: Math.max(bw - 1.5, 0.5), h: 12.5, rx: 2.5, fill: C.panel, layer: 'body', k: k });
          if (x.late > 0 && x.deadline != null) {
            var lx0 = X(x.deadline + 1);
            sc.add({ t: 'rect', x: lx0, y: cy - 7, w: Math.max(bx1 - lx0, 1), h: 14, rx: 2, fill: C.negative, op: 0.22, layer: 'body' });
          }
          if (done > 0) sc.add({ t: 'path', d: barPart(bx0, cy - 7, bw, 14, 3, done), fill: fill, layer: 'body' });
          sc.add({ t: 'rect', x: bx0 + 0.75, y: cy - 6.25, w: Math.max(bw - 1.5, 0.5), h: 12.5, rx: 2.5, stroke: fill, sw: 1.5, layer: 'body' });
          if (x.late > 0 && x.deadline != null) {
            var lx1 = X(x.deadline + 1);
            sc.add({ t: 'rect', x: lx1, y: cy - 6.25, w: Math.max(bx1 - lx1 - 0.75, 0.5), h: 12.5, rx: 2, stroke: C.negative, sw: 1.5, layer: 'body' });
          }
        } else {
        sc.add({ t: 'rect', x: bx0, y: cy - 7, w: bw, h: 14, rx: 3, fill: fill, layer: 'body', k: k });
        if (x.late > 0 && x.deadline != null) {
          var lx = X(x.deadline + 1);
          sc.add({ t: 'rect', x: lx, y: cy - 7, w: Math.max(bx1 - lx, 1), h: 14, rx: 2, fill: C.negative, layer: 'body', k: k });
        }
        }
        if (x.over.length && view.res !== false) sc.add({ t: 'rect', x: bx0 - 2, y: cy - 9, w: Math.max(bx1 - bx0, 2) + 4, h: 18, rx: 4, stroke: C.negative, sw: 1.4, dash: '3 2', layer: 'body' });
      }
      // Total float: how far it can slip.
      if (view.float && x.tf > 0) {
        var fx0 = X(x.ef), fx1 = X(x.ef + x.tf);
        sc.add({ t: 'line', x1: fx0 + (x.D === 0 ? 7 : 0), y1: cy, x2: fx1, y2: cy, stroke: C['chart-text'], sw: 1.2, op: 0.7, layer: 'body' });
        sc.add({ t: 'line', x1: fx1, y1: cy - 4, x2: fx1, y2: cy + 4, stroke: C['chart-text'], sw: 1.2, op: 0.7, layer: 'body' });
      }
      // The task's Deadline, the target its bar is measured against.
      if (x.deadline != null) {
        var dx = x.D === 0 && !x.endSide ? X(x.deadline) + ppd / 2 : X(x.deadline + 1);
        var dc = x.late ? C.negative : C.text;
        sc.add({ t: 'line', x1: dx, y1: y + 2, x2: dx, y2: y + rowH - 2, stroke: dc, sw: 1.4, dash: '2 2', layer: 'body' });
        sc.add({ t: 'poly', pts: [[dx - 4.5, y + 1], [dx + 4.5, y + 1], [dx, y + 7]], fill: dc, layer: 'body' });
      }
      // Who does it, beside the bar.
      var tag = view.tags && view.tags[k];
      if (tag) {
        var tx = Math.max(X(x.ef), view.float && x.tf > 0 ? X(x.ef + x.tf) : 0) + (x.D === 0 ? 12 : 6);
        if (x.late > 0) tx = Math.max(tx, X(x.ef) + 6);
        sc.add({ t: 'text', x: tx, y: cy + 4, s: fit(tag, 180, 10.5, 400), size: 10.5, fill: C['chart-text'], layer: 'body' });
      }
    });

    // Hit areas for hovering a row.
    if (view.page) vis.forEach(function (k) { sc.add({ t: 'rect', x: 0, y: yOf[k], w: W, h: rowH, fill: 'transparent', hit: true, cls: 'g-hit', k: k, layer: 'body' }); });
    linkHits.forEach(function (o) { sc.add(o); });

    // The timescale (held at the top as the chart scrolls).
    sc.add({ t: 'rect', x: labelW, y: 0, w: plotW + 1, h: headH, fill: C.panel, layer: 'scale' });
    sc.add({ t: 'line', x1: labelW, y1: headH - 0.5, x2: W, y2: headH - 0.5, stroke: C.border, sw: 1, layer: 'scale' });
    sc.add({ t: 'line', x1: labelW, y1: 22.5, x2: W, y2: 22.5, stroke: C.border, sw: 1, layer: 'scale' });
    upper.forEach(function (d0, i) {
      var a0 = Math.max(d0, t0), a1 = Math.min(i + 1 < upper.length ? upper[i + 1] : (gran === 'month' ? PS.dayOf(ymd(d0).y + 1, 1, 1) : nextMonth(d0)), t1);
      if (a1 <= a0) return;
      var p = ymd(d0), lab = gran === 'month' ? String(p.y) : PS.MONTHS[p.m - 1] + ' ' + p.y;
      var room = (a1 - a0) * ppd - 8;
      if (d0 > t0) sc.add({ t: 'line', x1: X(d0), y1: 0, x2: X(d0), y2: headH, stroke: C.border, sw: 1, layer: 'scale' });
      if (room > 14) sc.add({ t: 'text', x: X(a0) + 6, y: 16, s: fit(lab, room, 11, 600), size: 11, weight: 600, fill: C.text, layer: 'scale' });
    });
    lower.forEach(function (d0, i) {
      if (d0 < t0) return;
      var p = ymd(d0), lab, span;
      if (gran === 'day') {
        if (lowerStep > 1 && p.w !== 1) return;
        lab = String(p.d); span = lowerStep * ppd;
      } else if (gran === 'week') { lab = String(p.d); span = 7 * ppd; }
      else { span = (nextMonth(d0) - d0) * ppd; lab = span >= 26 ? PS.MONTHS[p.m - 1] : PS.MONTHS[p.m - 1].charAt(0); }
      if (span < 12) return;
      var cx = gran === 'day' && lowerStep === 1 ? X(d0) + ppd / 2 : X(d0) + Math.min(span, 30) / 2;
      sc.add({ t: 'text', x: gran === 'day' && lowerStep === 1 ? cx : X(d0) + 4, y: 38, s: lab, size: 10.5, anchor: gran === 'day' && lowerStep === 1 ? 'middle' : 'start',
               fill: gran === 'day' && (p.w === 0 || p.w === 6) ? C.muted : C['chart-text'], mono: true, layer: 'scale' });
    });

    // The names (held at the left as the chart scrolls).
    sc.add({ t: 'rect', x: 0, y: headH, w: labelW, h: H - headH, fill: C.panel, layer: 'labels' });
    vis.forEach(function (k, i) {
      var x = R[k], y = yOf[k];
      if (x.isParent) sc.add({ t: 'rect', x: 0, y: y, w: labelW, h: rowH, fill: C['input-bg'], layer: 'labels' });
      else if (i % 2) sc.add({ t: 'rect', x: 0, y: y, w: labelW, h: rowH, fill: C['bg-subtle'], op: 0.55, layer: 'labels' });
      var codeW = 46, ind = Math.min(x.level, 6) * 12;
      sc.add({ t: 'text', x: 10, y: y + 17, s: fit(x.code, codeW - 6, 10.5, 500, true), size: 10.5, weight: 500, fill: C.muted, mono: true, layer: 'labels' });
      var nm = x.name || '(no name)';
      var mark = x.isParent && project.rows[k].col ? '▸ ' : '';
      // A name too long for the row's one line takes two, a size smaller, before anything is cut.
      var nw = x.isParent ? 700 : 400, room = labelW - codeW - ind - 18, nx = 10 + codeW + ind, nfill = x.name ? C.text : C.muted;
      if (measure(mark + nm, 12, nw) <= room) sc.add({ t: 'text', x: nx, y: y + 17, s: mark + nm, size: 12, weight: nw, fill: nfill, layer: 'labels', k: k });
      else wrapLines(mark + nm, room, 10.5, nw, 2).forEach(function (ln, j, all) {
        sc.add({ t: 'text', x: nx, y: y + (all.length > 1 ? 11.5 + j * 11 : 16.5), s: ln, size: 10.5, weight: nw, fill: nfill, layer: 'labels', k: k });
      });
    });
    sc.add({ t: 'line', x1: labelW - 0.5, y1: headH, x2: labelW - 0.5, y2: H, stroke: C.border, sw: 1, layer: 'labels' });
    // The corner over the names.
    sc.add({ t: 'rect', x: 0, y: 0, w: labelW, h: headH, fill: C.panel, layer: 'corner' });
    sc.add({ t: 'text', x: 10, y: 38, s: 'WBS', size: 10.5, weight: 600, fill: C.muted, layer: 'corner' });
    sc.add({ t: 'text', x: 56, y: 38, s: 'Task', size: 10.5, weight: 600, fill: C.muted, layer: 'corner' });
    sc.add({ t: 'line', x1: 0, y1: headH - 0.5, x2: labelW, y2: headH - 0.5, stroke: C.border, sw: 1, layer: 'corner' });
    sc.add({ t: 'line', x1: labelW - 0.5, y1: 0, x2: labelW - 0.5, y2: headH, stroke: C.border, sw: 1, layer: 'corner' });

    return { scene: sc, vis: vis, yOf: yOf, rowH: rowH, headH: headH, labelW: labelW, t0: t0, t1: t1, ppd: ppd, X: X };
  }
  /* The part of a bar from its left end to the share f of its width, as a
     path: rounded on the left, and on the right too once it is whole. */
  function barPart(x, y, w, h, rx, f) {
    var fw = Math.max(1.5, w * f);
    rx = Math.min(rx, w / 2, h / 2);
    if (f >= 1 - 1e-9) return 'M' + r2(x + rx) + ' ' + r2(y) + 'H' + r2(x + w - rx) + 'Q' + r2(x + w) + ' ' + r2(y) + ' ' + r2(x + w) + ' ' + r2(y + rx) +
      'V' + r2(y + h - rx) + 'Q' + r2(x + w) + ' ' + r2(y + h) + ' ' + r2(x + w - rx) + ' ' + r2(y + h) + 'H' + r2(x + rx) +
      'Q' + r2(x) + ' ' + r2(y + h) + ' ' + r2(x) + ' ' + r2(y + h - rx) + 'V' + r2(y + rx) + 'Q' + r2(x) + ' ' + r2(y) + ' ' + r2(x + rx) + ' ' + r2(y) + 'Z';
    if (fw <= rx) return 'M' + r2(x) + ' ' + r2(y + rx) + 'V' + r2(y + h - rx) + 'H' + r2(x + fw) + 'V' + r2(y + rx) + 'Z';
    return 'M' + r2(x + rx) + ' ' + r2(y) + 'H' + r2(x + fw) + 'V' + r2(y + h) + 'H' + r2(x + rx) +
      'Q' + r2(x) + ' ' + r2(y + h) + ' ' + r2(x) + ' ' + r2(y + h - rx) + 'V' + r2(y + rx) + 'Q' + r2(x) + ' ' + r2(y) + ' ' + r2(x + rx) + ' ' + r2(y) + 'Z';
  }
  // The part of a milestone's diamond (centre mx, cy, half-width r) left of the share f of its width.
  function diamondPart(mx, cy, r, f) {
    if (f >= 1 - 1e-9) return [[mx, cy - r], [mx + r, cy], [mx, cy + r], [mx - r, cy]];
    var xc = mx - r + 2 * r * f;
    if (xc <= mx) { var hy = xc - (mx - r); return [[mx - r, cy], [xc, cy - hy], [xc, cy + hy]]; }
    var hz = mx + r - xc;
    return [[mx - r, cy], [mx, cy - r], [xc, cy - hz], [xc, cy + hz], [mx, cy + r]];
  }
  // A link to a row inside a closed phase is drawn to the phase.
  function topVisible(S, project, k, yOf) {
    var i = k;
    while (i >= 0 && yOf[i] == null) i = S.rows[i].parent;
    return i < 0 ? k : i;
  }
  // The day width that fits the plot into w pixels, kept readable.
  function fitPpd(S, project, gran, w) {
    var rg = chartRange(S, project, gran);
    var p = w / Math.max(1, rg.t1 - rg.t0);
    var G = GRAN[gran];
    return Math.max(G.min, Math.min(G.ppd * 2.2, p));
  }

  /* ══ The arrow diagram (activity on arrow) ══════════════════════════════
     Events in columns by their rank, ordered in each column to cross as few
     arrows as it can (barycentre sweeps), then set at heights that keep
     arrows level (each column placed by isotonic regression on its
     neighbours' heights, the critical path weighted to run straight). */
  function aoaLayout(A, S, view) {
    var nodes = A.nodes, arrows = A.arrows, R = S.rows;
    var colW = view.colW || 170, gapY = view.gapY || 92, M = 40;
    // Room beside and above the outermost centres: an event's ring, or half a node's box.
    var padX = view.padX != null ? view.padX : 24, padY = view.padY != null ? view.padY : 24;
    var V = {}, layers = [];
    nodes.forEach(function (N) { V[N.key] = { key: N.key, rank: N.rank, real: N, ins: [], outs: [] }; });
    var maxRank = 0;
    nodes.forEach(function (N) { maxRank = Math.max(maxRank, N.rank); });
    for (var r = 0; r <= maxRank; r++) layers.push([]);
    nodes.forEach(function (N) { layers[N.rank].push(V[N.key]); });
    // Split each arrow that spans columns into a chain through virtual points.
    var chains = arrows.map(function (a, ai) {
      var f = V[a.from], t = V[a.to], chain = [f];
      for (var rr = f.rank + 1; rr < t.rank; rr++) {
        var v = { key: 'v' + ai + ':' + rr, rank: rr, virt: true, ins: [], outs: [] };
        V[v.key] = v; layers[rr].push(v); chain.push(v);
      }
      chain.push(t);
      var w = a.critical ? 4 : a.kind === 'act' ? 1.5 : 1;
      for (var i = 0; i + 1 < chain.length; i++) { chain[i].outs.push({ n: chain[i + 1], w: w }); chain[i + 1].ins.push({ n: chain[i], w: w }); }
      return chain;
    });
    // Order: start from a walk that keeps the critical path first.
    layers.forEach(function (L) { L.forEach(function (v, i) { v.pos = i; }); });
    function sweep(down) {
      var seq = down ? layers.slice(1) : layers.slice(0, -1).reverse();
      seq.forEach(function (L) {
        L.forEach(function (v) {
          var nb = down ? v.ins : v.outs, s = 0, c = 0;
          nb.forEach(function (e) { s += e.n.pos * e.w; c += e.w; });
          v.bc = c ? s / c : v.pos;
        });
        L.sort(function (a, b) { return a.bc - b.bc || a.pos - b.pos; });
        L.forEach(function (v, i) { v.pos = i; });
      });
    }
    function crossings() {
      var n = 0;
      for (var i = 0; i + 1 < layers.length; i++) {
        var es = [];
        layers[i].forEach(function (v) { v.outs.forEach(function (e) { es.push([v.pos, e.n.pos]); }); });
        for (var a = 0; a < es.length; a++) for (var b = a + 1; b < es.length; b++) {
          if ((es[a][0] - es[b][0]) * (es[a][1] - es[b][1]) < 0) n++;
        }
      }
      return n;
    }
    // Critical events first in each column.
    layers.forEach(function (L) {
      L.sort(function (a, b) { return ((b.real && b.real.critical) ? 1 : 0) - ((a.real && a.real.critical) ? 1 : 0); });
      L.forEach(function (v, i) { v.pos = i; });
    });
    var best = layers.map(function (L) { return L.slice(); }), bestN = crossings();
    for (var it = 0; it < 16; it++) {
      sweep(it % 2 === 0);
      var n = crossings();
      if (n < bestN) { bestN = n; best = layers.map(function (L) { return L.slice(); }); }
    }
    layers = best;
    layers.forEach(function (L) { L.forEach(function (v, i) { v.pos = i; v.y = i * gapY; }); });
    // Heights: each column placed where its neighbours pull it, in order, a gap apart.
    function place(L, useIn, useOut) {
      var want = L.map(function (v) {
        var s = 0, c = 0;
        if (useIn) v.ins.forEach(function (e) { s += e.n.y * e.w; c += e.w; });
        if (useOut) v.outs.forEach(function (e) { s += e.n.y * e.w; c += e.w; });
        return c ? s / c : v.y;
      });
      var gap = L.map(function (v, i) { return i * gapY; });
      var z = want.map(function (w, i) { return w - gap[i]; });
      var fitv = isotonic(z);
      L.forEach(function (v, i) { v.y = fitv[i] + gap[i]; });
    }
    for (var pass = 0; pass < 14; pass++) {
      if (pass % 2 === 0) for (var a1 = 1; a1 < layers.length; a1++) place(layers[a1], true, pass > 3);
      else for (var a2 = layers.length - 2; a2 >= 0; a2--) place(layers[a2], pass > 3, true);
    }
    // A long arrow runs straight: its points through the columns it crosses
    // share one height, where each column has room for it. Level with one of
    // its events if it can be, else the height that moves it least.
    layers.forEach(function (L) { L.forEach(function (v, i) { v.pos = i; v.layer = L; }); });
    chains.slice().sort(function (a, b) { return b.length - a.length; }).forEach(function (chain) {
      var mid = chain.slice(1, -1);
      if (!mid.length) return;
      function fits(Y) {
        return mid.every(function (v) {
          var L = v.layer, up = L[v.pos - 1], dn = L[v.pos + 1];
          return (!up || Y - up.y >= gapY - 0.5) && (!dn || dn.y - Y >= gapY - 0.5);
        });
      }
      var ys = mid.map(function (v) { return v.y; }).sort(function (a, b) { return a - b; });
      var ends = [chain[chain.length - 1].y, chain[0].y].filter(fits);
      var pick = ends.length ? ends[0] : null;
      if (pick == null) {
        var cost = Infinity;
        [ys[Math.floor(ys.length / 2)], ys[0], ys[ys.length - 1]].forEach(function (Y) {
          if (!fits(Y)) return;
          var c = 0;
          ys.forEach(function (y) { c += Math.abs(y - Y); });
          if (c < cost) { cost = c; pick = Y; }
        });
      }
      if (pick != null) mid.forEach(function (v) { v.y = pick; });
    });
    var minY = Infinity, maxY = -Infinity;
    Object.keys(V).forEach(function (k) { var v = V[k]; if (v.y < minY) minY = v.y; if (v.y > maxY) maxY = v.y; });
    if (!isFinite(minY)) { minY = 0; maxY = 0; }
    Object.keys(V).forEach(function (k) { var v = V[k]; v.y = v.y - minY + M + padY; v.x = M + padX + v.rank * colW; });
    return { V: V, chains: chains, W: M * 2 + padX * 2 + maxRank * colW, H: maxY - minY + M * 2 + padY * 2 + 16, colW: colW };
  }
  // Least squares under the order constraint (pool adjacent violators).
  function isotonic(z) {
    var blocks = [];
    z.forEach(function (v) {
      blocks.push({ s: v, n: 1 });
      while (blocks.length > 1 && blocks[blocks.length - 2].s / blocks[blocks.length - 2].n > blocks[blocks.length - 1].s / blocks[blocks.length - 1].n) {
        var b = blocks.pop(), a = blocks[blocks.length - 1];
        a.s += b.s; a.n += b.n;
      }
    });
    var out = [];
    blocks.forEach(function (b) { for (var i = 0; i < b.n; i++) out.push(b.s / b.n); });
    return out;
  }

  /* view: { gran, page, codes: show WBS codes in labels } */
  /* An event's ring is as big as its earliest and latest times need: each
     sits in its half of the ring's lower part, inside the rim, at TF px. The
     same size for every event of a diagram, so they read as one set. */
  var TF = 9;
  function eventRadius(A, gran) {
    var tw = 0;
    A.nodes.forEach(function (N) {
      tw = Math.max(tw, measure(dayTag(N.eet, gran), TF, 500, true), measure(dayTag(N.let, gran), TF, 500, true));
    });
    // The half chord at the text's baseline (13 px below the centre) holds the text and 2 px either side.
    return Math.max(22, Math.ceil(Math.sqrt(Math.pow(tw + 4, 2) + 13 * 13)));
  }
  function arrowGeom(A, gran) {
    var NR = eventRadius(A, gran);
    return { NR: NR, colW: 170 + 2 * (NR - 22), pad: NR + 2 };
  }
  /* A path through points q (a chain's ends at the nodes' rims): each step a
     curve that leaves and arrives level, as the columns read. In a layout made
     by hand or by Compact a step straight across or down is drawn straight,
     and where two such steps meet at a lane's corner the corner is rounded.
     Returns the path, points along the longest run outside the lanes (where a
     label may stand) and the middle of its longest straight step.          */
  function route(q, chain, plain, labelsOnly) {
    var n = q.length, cut = [], d = 'M' + r2(q[0][0]) + ' ' + r2(q[0][1]);
    function axis(a, b) { return Math.abs(a[1] - b[1]) < 0.01 ? 'h' : Math.abs(a[0] - b[0]) < 0.01 ? 'v' : null; }
    if (!plain) for (var i = 1; i + 1 < n; i++) {
      var a = q[i - 1], p = q[i], b = q[i + 1], ax = axis(a, p), bx = axis(p, b);
      if (!ax || !bx || ax === bx) continue;
      var l1 = Math.hypot(p[0] - a[0], p[1] - a[1]), l2 = Math.hypot(b[0] - p[0], b[1] - p[1]), r = Math.min(9, l1 / 2, l2 / 2);
      cut[i] = { inn: [p[0] - (p[0] - a[0]) / l1 * r, p[1] - (p[1] - a[1]) / l1 * r], out: [p[0] + (b[0] - p[0]) / l2 * r, p[1] + (b[1] - p[1]) / l2 * r] };
    }
    var runs = [[q[0]]], pen = q[0], best = [(q[0][0] + q[1][0]) / 2, (q[0][1] + q[1][1]) / 2], bl = -1;
    for (var j = 1; j < n; j++) {
      var A0 = pen, B0 = cut[j] ? cut[j].inn : q[j], lane = !plain && chain[j].lane && chain[j - 1].lane, run = lane ? [] : runs[runs.length - 1];
      if (!plain && axis(q[j - 1], q[j])) {
        d += 'L' + r2(B0[0]) + ' ' + r2(B0[1]);
        for (var li = 1; li <= 8; li++) run.push([A0[0] + (B0[0] - A0[0]) * li / 8, A0[1] + (B0[1] - A0[1]) * li / 8]);
      } else {
        var c1x = A0[0] + (B0[0] - A0[0]) * 0.5;
        d += 'C' + r2(c1x) + ' ' + r2(A0[1]) + ' ' + r2(c1x) + ' ' + r2(B0[1]) + ' ' + r2(B0[0]) + ' ' + r2(B0[1]);
        for (var ci = 1; ci <= 8; ci++) {
          var t2 = ci / 8, u2 = 1 - t2, b0 = u2 * u2 * u2, b1 = 3 * u2 * u2 * t2, b2 = 3 * u2 * t2 * t2, b3 = t2 * t2 * t2;
          run.push([b0 * A0[0] + (b1 + b2) * c1x + b3 * B0[0], (b0 + b1) * A0[1] + (b2 + b3) * B0[1]]);
        }
      }
      if (cut[j]) { d += 'Q' + r2(q[j][0]) + ' ' + r2(q[j][1]) + ' ' + r2(cut[j].out[0]) + ' ' + r2(cut[j].out[1]); pen = cut[j].out; }
      else pen = q[j];
      // A lane is no place for a label: the run before it ends, a new one starts after it.
      if (lane) { if (runs[runs.length - 1].length > 1) runs.push([pen]); else runs[runs.length - 1] = [pen]; continue; }
      var l = Math.abs(q[j][0] - q[j - 1][0]) - Math.abs(q[j][1] - q[j - 1][1]) * 0.5;
      if (l > bl) { bl = l; best = [(q[j - 1][0] + q[j][0]) / 2, (q[j - 1][1] + q[j][1]) / 2]; }
    }
    function len(r) { var s = 0; for (var i = 1; i < r.length; i++) s += Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]); return s; }
    var long = runs.filter(function (r) { return r.length > 1; }).sort(function (x, y) { return len(y) - len(x); })[0] || runs[0];
    // The best step must lie on the run the label keeps to.
    if (best && runs.length > 1 && !long.some(function (p) { return Math.hypot(p[0] - best[0], p[1] - best[1]) < 40; })) best = null;
    if (!best && !labelsOnly) best = long[Math.floor(long.length / 2)];
    return { d: d, run: long, best: best };
  }
  /* % complete on an arrow: a pill reading 45%, or a filled one with a tick
     once the work is done. */
  function pctBadge(pct) {
    var done = pct >= 100, s = done ? '' : Math.round(Math.max(0, pct)) + '%';
    return { done: done, s: s, w: done ? 22 : measure(s, 9.5, 700) + 10, h: 14 };
  }
  function tickPath(sz) {
    return 'M' + r2(-0.42 * sz) + ' ' + r2(0.02 * sz) + 'L' + r2(-0.12 * sz) + ' ' + r2(0.32 * sz) + 'L' + r2(0.45 * sz) + ' ' + r2(-0.3 * sz);
  }
  function drawBadge(sc, x, y, b, col, C, k) {
    sc.add({ t: 'rect', x: x - b.w / 2, y: y - b.h / 2, w: b.w, h: b.h, rx: b.h / 2, fill: b.done ? col : C.panel, stroke: col, sw: 1.4, k: k });
    if (b.done) sc.add({ t: 'path', d: tickPath(10), tx: x, ty: y, stroke: C.panel, sw: 1.9, cap: 'round', join: 'round', k: k });
    else sc.add({ t: 'text', x: x, y: y + 3.4, s: b.s, size: 9.5, weight: 700, anchor: 'middle', fill: C.text, k: k });
  }
  /* % complete as a ring (centre cx, cy, radius r): a track, the share done
     drawn clockwise from the top, the figure in the middle. Done, the ring is
     whole with a tick in it. */
  function progressRing(sc, cx, cy, r, pct, col, C, label) {
    var f = Math.max(0, Math.min(1, (pct || 0) / 100)), sw = 3.2;
    sc.add({ t: 'circle', cx: cx, cy: cy, r: r, fill: C.panel, stroke: C.border, sw: sw });
    if (f >= 1) {
      sc.add({ t: 'circle', cx: cx, cy: cy, r: r, fill: 'none', stroke: col, sw: sw });
      if (label == null) { sc.add({ t: 'path', d: tickPath(r * 0.95), tx: cx, ty: cy, stroke: col, sw: 2.2, cap: 'round', join: 'round' }); return; }
    } else if (f > 0) {
      var a = f * 2 * Math.PI, ex = cx + r * Math.sin(a), ey = cy - r * Math.cos(a);
      sc.add({ t: 'path', d: 'M' + r2(cx) + ' ' + r2(cy - r) + 'A' + r + ' ' + r + ' 0 ' + (f > 0.5 ? 1 : 0) + ' 1 ' + r2(ex) + ' ' + r2(ey), stroke: col, sw: sw, cap: 'round' });
    }
    var s = label != null ? label : Math.round(f * 100) + '%';
    if (s) sc.add({ t: 'text', x: cx, y: cy + 3.2, s: s, size: s.length > 3 ? 8 : 9, weight: 700, anchor: 'middle', fill: C.text });
  }
  function arrow(A, S, project, view, C) {
    var gran = view.gran || 'day', geo = arrowGeom(A, gran), NR = geo.NR;
    var L = view.layout || aoaLayout(A, S, { colW: geo.colW, padX: geo.pad, padY: geo.pad }), V = L.V, R = S.rows;
    var sc = new Scene(Math.max(L.W, 320), Math.max(L.H, 200));
    sc.add({ t: 'rect', x: 0, y: 0, w: sc.w, h: sc.h, fill: C.panel });
    // How many arrows join the same two events, so they bow apart.
    var pairCount = {}, pairSeen = {};
    A.arrows.forEach(function (a) { var k = a.from + '>' + a.to; pairCount[k] = (pairCount[k] || 0) + 1; });
    var labels = [];
    A.arrows.forEach(function (a, ai) {
      var chain = L.chains[ai], pk = a.from + '>' + a.to;
      var idx = pairSeen[pk] = (pairSeen[pk] || 0) + 1, cnt = pairCount[pk];
      var bow = cnt > 1 ? (idx - (cnt + 1) / 2) * 30 : 0;
      var pts = chain.map(function (v) { return [v.x, v.y]; });
      // Placed by hand, a straight arrow may run through another event: it bows round it.
      if (L.manual && pts.length === 2) bow += clearBow(pts[0], pts[1], a, bow);
      // Leave each event at its rim.
      var p0 = pts[0], p1 = pts[1], pn = pts[pts.length - 1], pm = pts[pts.length - 2];
      var st = rim(p0, p1, NR), en = rim(pn, pm, NR + 2);
      var col = a.critical ? C.gold : a.kind === 'act' ? C['line-a'] : C['chart-text'];
      var sw = a.critical ? 2.4 : a.kind === 'act' ? 1.6 : 1.2;
      var dash = a.kind === 'act' ? null : '5 4';
      var d;
      if (pts.length === 2) {
        if (bow) {
          var mx = (st[0] + en[0]) / 2, my = (st[1] + en[1]) / 2;
          var dx = en[0] - st[0], dy = en[1] - st[1], len = Math.hypot(dx, dy) || 1;
          var cx = mx - dy / len * bow * 2, cy = my + dx / len * bow * 2;
          d = 'M' + r2(st[0]) + ' ' + r2(st[1]) + 'Q' + r2(cx) + ' ' + r2(cy) + ' ' + r2(en[0]) + ' ' + r2(en[1]);
          en = [en[0], en[1]]; var tang = [en[0] - cx, en[1] - cy];
          head(sc, en, tang, col);
          var qs = [];
          for (var qi = 0; qi <= 16; qi++) { var t = qi / 16, u = 1 - t; qs.push([u * u * st[0] + 2 * u * t * cx + t * t * en[0], u * u * st[1] + 2 * u * t * cy + t * t * en[1]]); }
          labels.push(labelOn(a, qs, null));
        } else {
          d = 'M' + r2(st[0]) + ' ' + r2(st[1]) + 'L' + r2(en[0]) + ' ' + r2(en[1]);
          head(sc, en, [en[0] - st[0], en[1] - st[1]], col);
          labels.push(labelOn(a, [st, en], null));
        }
      } else {
        var q = [st].concat(pts.slice(1, -1)).concat([en]);
        d = 'M' + r2(q[0][0]) + ' ' + r2(q[0][1]);
        var rt = route(q, chain, !L.manual, true);
        d = rt.d;
        head(sc, en, [en[0] - (q[q.length - 2][0] + (en[0] - q[q.length - 2][0]) * 0.5), 0], col);
        labels.push(labelOn(a, rt.run, rt.best));
      }
      // An activity is keyed by its row, a labelled link (SS, FF, SF, a lag) by 'l' and its link's place in the project.
      var key = a.kind === 'act' ? a.row : a.kind === 'link' && a.link ? 'l' + a.link.src : null;
      sc.add({ t: 'path', d: d, stroke: col, sw: sw, dash: dash, cap: 'round', k: key, cls: a.kind === 'act' ? 'a-act' : null });
      if (view.page && key != null) sc.add({ t: 'path', d: d, stroke: 'transparent', sw: 12, hit: true, cls: a.kind === 'act' ? 'a-hit' : 'a-lhit', k: key });
    });
    function clearBow(p, q, a, base) {
      var others = A.nodes.filter(function (N) { return N.key !== a.from && N.key !== a.to; }).map(function (N) { return V[N.key]; });
      function hits(b) {
        var st = rim(p, q, NR), en = rim(q, p, NR + 2), dx = en[0] - st[0], dy = en[1] - st[1], len = Math.hypot(dx, dy) || 1;
        var cx = (st[0] + en[0]) / 2 - dy / len * b * 2, cy = (st[1] + en[1]) / 2 + dx / len * b * 2, n = 0;
        for (var i = 1; i < 20; i++) {
          var t = i / 20, u = 1 - t, x = u * u * st[0] + 2 * u * t * cx + t * t * en[0], y = u * u * st[1] + 2 * u * t * cy + t * t * en[1];
          others.forEach(function (o) { if (Math.hypot(o.x - x, o.y - y) < NR + 7) n++; });
          if (x < 8 || y < 8 || x > sc.w - 8 || y > sc.h - 8) n += 2;     // and never out of the drawing
        }
        return n;
      }
      var best = 0, bn = hits(base);
      [26, -26, 52, -52, 80, -80, 112, -112, 150, -150].forEach(function (d) {
        if (!bn) return;
        var n = hits(base + d);
        if (n < bn) { bn = n; best = d; }
      });
      return best;
    }
    // A label's places to stand: where it reads best first (the middle, or
    // the longest straight run), then further along the arrow either way.
    function labelOn(a, pts, best) {
      var acc = [0];
      for (var i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      var len = acc[acc.length - 1] || 1;
      function at(f) {
        var want = f * len, j = 1;
        while (j < acc.length - 1 && acc[j] < want) j++;
        var seg = acc[j] - acc[j - 1] || 1, t = (want - acc[j - 1]) / seg;
        return [pts[j - 1][0] + (pts[j][0] - pts[j - 1][0]) * t, pts[j - 1][1] + (pts[j][1] - pts[j - 1][1]) * t];
      }
      var cands = best ? [best] : [];
      [0.5, 0.4, 0.6, 0.3, 0.7, 0.22, 0.78].forEach(function (f) { cands.push(at(f)); });
      var lb = labelAt(a, cands[0]);
      lb.cands = cands;
      lb.len = len;
      return lb;
    }
    function labelAt(a, at) {
      var top = '', bot = '';
      if (a.kind === 'act') {
        var x = R[a.row];
        top = (view.codes ? x.code + ' ' : '') + (x.name || '(no name)');
        bot = durTag(x.D, gran);
      } else if (a.kind === 'link') {
        top = linkTag(a.type, a.lag, gran);
      } else if (a.delay) {
        top = 'wait ' + durTag(a.delay, gran);
      }
      var lb = { a: a, x: at[0], y: at[1], top: top, bot: bot };
      // With Actuals, an activity's % complete sits on its arrow, its name and length a little further off.
      if (view.actual && a.kind === 'act') { lb.pct = R[a.row].pct || 0; lb.pill = pctBadge(lb.pct); }
      return lb;
    }
    // Labels over the arrows, with a halo so a crossing line does not cut them.
    // Each takes the first of its places that is clear of the events and of
    // the labels already placed: critical work first, then the rest by the
    // shortest arrow (it has the least room to move), links and waits last.
    var maxLab = Math.max(60, L.colW - 2 * NR - 8);
    var taken = [];
    A.nodes.forEach(function (N) { var v = V[N.key]; taken.push([v.x - NR - 2, v.y - NR - 2, v.x + NR + 2, v.y + NR + 2]); });
    function overlap(b) {
      var s = 0;
      taken.forEach(function (t) {
        var w = Math.min(b[2], t[2]) - Math.max(b[0], t[0]), h = Math.min(b[3], t[3]) - Math.max(b[1], t[1]);
        if (w > 0 && h > 0) s += w * h;
      });
      return s;
    }
    function rank(lb) { return lb.a.kind === 'act' ? (lb.a.critical ? 0 : 1) : 2; }
    labels.slice().sort(function (p, q) { return rank(p) - rank(q) || p.len - q.len; }).forEach(function (lb) {
      var big = lb.a.kind === 'act', fs = big ? 11.5 : 10.5, fw = big ? 600 : 500;
      // A name too long for one line takes two over the arrow, never an ellipsis while two lines hold it.
      lb.lines = lb.top ? wrapLines(lb.top, maxLab, fs, fw, big ? 2 : 1) : [];
      var w = 0;
      lb.lines.forEach(function (s) { w = Math.max(w, measure(s, fs, fw)); });
      w = Math.max(w, lb.bot ? measure(lb.bot, 10.5, 500, true) : 0, lb.pill ? lb.pill.w : 0) + 6;
      lb.gap = lb.pill ? 3 : 0;
      var above = lb.lines.length ? 6 + lb.gap + 13.5 * lb.lines.length : lb.pill ? 7 : 0;
      var below = lb.bot ? 19 + lb.gap : lb.pill ? 7 : 0;
      var bestB = null, bestO = Infinity;
      lb.cands.forEach(function (c) {
        if (bestO === 0) return;
        var b = [c[0] - w / 2, c[1] - above, c[0] + w / 2, c[1] + below];
        var o = overlap(b);
        if (o < bestO) { bestO = o; bestB = b; lb.x = c[0]; lb.y = c[1]; }
      });
      if (bestB) taken.push(bestB);
    });
    labels.forEach(function (lb) {
      var a = lb.a, crit = a.critical, colT = a.kind === 'act' ? C.text : C['chart-text'];
      var halo = C.panel;
      var gap = lb.gap || 0;
      (lb.lines || []).forEach(function (s, j, all) {
        sc.add({ t: 'text', x: lb.x, y: lb.y - 6 - gap - (all.length - 1 - j) * 13.5, s: s, size: a.kind === 'act' ? 11.5 : 10.5,
                 weight: a.kind === 'act' ? 600 : 500, anchor: 'middle', fill: crit && a.kind === 'act' ? C.text : colT, halo: halo, k: a.kind === 'act' ? a.row : null });
      });
      if (lb.bot) sc.add({ t: 'text', x: lb.x, y: lb.y + 15 + gap, s: lb.bot, size: 10.5, anchor: 'middle', fill: crit ? C.gold : C['chart-text'], mono: true, halo: halo, weight: 500 });
      if (lb.pill) drawBadge(sc, lb.x, lb.y, lb.pill, crit ? C.gold : C['line-a'], C, a.row);
    });
    // The events.
    A.nodes.forEach(function (N) {
      var v = V[N.key], crit = N.critical;
      var ring = crit ? C.gold : C['chart-text'];
      sc.add({ t: 'circle', cx: v.x, cy: v.y, r: NR, fill: C.panel, stroke: ring, sw: crit ? 2.4 : 1.4, k: 'n' + N.num, cls: 'a-node' });
      sc.add({ t: 'line', x1: v.x - NR + 2, y1: v.y + 1, x2: v.x + NR - 2, y2: v.y + 1, stroke: ring, sw: 1, op: 0.7 });
      sc.add({ t: 'line', x1: v.x, y1: v.y + 1, x2: v.x, y2: v.y + NR - 1, stroke: ring, sw: 1, op: 0.7 });
      sc.add({ t: 'text', x: v.x, y: v.y - 6, s: String(N.num), size: 12, weight: 700, anchor: 'middle', fill: C.text });
      // Its earliest and latest time: a point in time, so D4 (day 4), never 4d.
      // Each is centred between the divider and the rim at its baseline, so neither crosses either.
      var eet = dayTag(N.eet, gran), let_ = dayTag(N.let, gran), hc = Math.sqrt(NR * NR - 169), cx = (2 + hc) / 2;
      sc.add({ t: 'text', x: v.x - cx, y: v.y + 13, s: eet, size: TF, anchor: 'middle', fill: C.text, mono: true, weight: 500 });
      sc.add({ t: 'text', x: v.x + cx, y: v.y + 13, s: let_, size: TF, anchor: 'middle', fill: crit ? C.gold : C.muted, mono: true, weight: 500 });
      // On the page the whole ring is one thing to point at, its numbers included.
      if (view.page) sc.add({ t: 'circle', cx: v.x, cy: v.y, r: NR + 2, fill: 'transparent', hit: true, cls: 'a-nhit', k: 'n' + N.num });
    });
    return { scene: sc, layout: L, NR: NR };
  }
  function rim(p, toward, r) {
    var dx = toward[0] - p[0], dy = toward[1] - p[1], l = Math.hypot(dx, dy) || 1;
    return [p[0] + dx / l * r, p[1] + dy / l * r];
  }
  function head(sc, tip, dir, col) {
    var l = Math.hypot(dir[0], dir[1]) || 1, ux = dir[0] / l, uy = dir[1] / l;
    var bx = tip[0] - ux * 9, by = tip[1] - uy * 9;
    sc.add({ t: 'poly', pts: [[tip[0], tip[1]], [bx - uy * 4.2, by + ux * 4.2], [bx + uy * 4.2, by - ux * 4.2]], fill: col });
  }

  /* ══ The node diagram (activity on node, AON) ═══════════════════════════
     Each activity is a box and each link an arrow from the finish side of
     one box to the start side of the next, laid out as the arrow diagram's
     events are (a column for each step of the longest chain of links before
     a box). A box reads as in a textbook, its key drawn above the diagram:
        earliest start | duration    | earliest finish
        WBS code and task name
        latest start   | total float | latest finish
     Times are points (D0 is the first day, D4 four days after it) and the
     duration and float are lengths (4d), so the two never read alike.
     view: { gran, page, actual }. actual: each box holds its % complete as
     a ring. Returns the scene and, for the page, where each box is
     (boxes[row]: x0, y0, x1, y1, cx, cy).                                 */
  var NB = { w: 178, h: 76, band: 19 };
  // A name over at most two lines: as many words as fit the first (w1), the rest cut to fit the second (w2).
  function wrap2(s, w1, w2, size, weight) {
    var words = String(s).split(/\s+/).filter(Boolean), l1 = '', i = 0;
    while (i < words.length) {
      var t = l1 ? l1 + ' ' + words[i] : words[i];
      if (measure(t, size, weight) <= w1) { l1 = t; i++; } else break;
    }
    if (!l1) return [fit(s, w1, size, weight), ''];
    var rest = words.slice(i).join(' ');
    return [l1, rest ? fit(rest, w2, size, weight) : ''];
  }
  // One box: its frame, the bands, the six figures and the name. cell = { es, dur, ef, code, name, ls, tf, lf, ms }.
  function nodeBox(sc, x0, y0, cell, st, k) {
    var w = NB.w, h = NB.h, b = NB.band, C = st.C;
    sc.add({ t: 'rect', x: x0, y: y0, w: w, h: h, rx: 5, fill: C.panel, stroke: st.ring, sw: st.sw, k: k, cls: k != null ? 'n-box' : null });
    sc.add({ t: 'rect', x: x0 + 1, y: y0 + 1, w: w - 2, h: b - 1, rx: 4, fill: C['bg-subtle'], op: 0.9 });
    sc.add({ t: 'rect', x: x0 + 1, y: y0 + h - b, w: w - 2, h: b - 1, rx: 4, fill: C['bg-subtle'], op: 0.9 });
    [y0 + b, y0 + h - b].forEach(function (y) { sc.add({ t: 'line', x1: x0, y1: y, x2: x0 + w, y2: y, stroke: st.ring, sw: 1, op: 0.45 }); });
    [x0 + w / 3, x0 + 2 * w / 3].forEach(function (x) {
      sc.add({ t: 'line', x1: x, y1: y0, x2: x, y2: y0 + b, stroke: st.ring, sw: 1, op: 0.45 });
      sc.add({ t: 'line', x1: x, y1: y0 + h - b, x2: x, y2: y0 + h, stroke: st.ring, sw: 1, op: 0.45 });
    });
    var fs = st.key ? 9 : 10, ty = y0 + 13.2, by = y0 + h - 5.8;
    function cellText(x, y, s, fill, weight) { sc.add({ t: 'text', x: x, y: y, s: fit(s, w / 3 - 6, fs, weight || 500, !st.key), size: fs, anchor: 'middle', fill: fill, mono: !st.key, weight: weight || 500 }); }
    cellText(x0 + w / 6, ty, cell.es, C.text);
    cellText(x0 + w / 2, ty, cell.dur, st.key ? C.muted : C['chart-text'], 600);
    cellText(x0 + 5 * w / 6, ty, cell.ef, C.text);
    cellText(x0 + w / 6, by, cell.ls, st.key ? C.text : C.muted);
    cellText(x0 + w / 2, by, cell.tf, st.tfCol || C['chart-text'], 600);
    cellText(x0 + 5 * w / 6, by, cell.lf, st.key ? C.text : C.muted);
    // The middle: a milestone's diamond, the code, then the name on one or two lines.
    var mx = x0 + 7, mid = y0 + h / 2;
    if (cell.ms) { sc.add({ t: 'poly', pts: [[mx + 4, mid - 5], [mx + 9, mid], [mx + 4, mid + 5], [mx - 1, mid]], fill: st.ring }); mx += 13; }
    var codeW = cell.code ? Math.min(46, measure(cell.code, 10, 500, true)) + 6 : 0;
    // With Actuals, its % complete as a ring at the right of the middle, the name beside it.
    var RR = 13, ringW = cell.pct != null ? 2 * RR + 6 : 0;
    if (ringW) progressRing(sc, x0 + w - 7 - RR, mid, RR, cell.pct, st.pctCol || st.ring, C, cell.pctLabel);
    var nm = wrap2(cell.name, w - 14 - (mx - x0 - 7) - codeW - ringW, w - 14 - ringW, 11.5, 600);
    var y1 = nm[1] ? mid - 2.5 : mid + 4;
    if (cell.code) sc.add({ t: 'text', x: mx, y: y1, s: fit(cell.code, 46, 10, 500, true), size: 10, weight: 500, fill: C.muted, mono: true });
    sc.add({ t: 'text', x: mx + codeW, y: y1, s: nm[0], size: 11.5, weight: 600, fill: st.nameCol || C.text });
    if (nm[1]) sc.add({ t: 'text', x: x0 + 7, y: y1 + 13.5, s: nm[1], size: 11.5, weight: 600, fill: st.nameCol || C.text });
  }
  /* A hand-placed link from st (a box's right side) to en (another's left),
     clear of the boxes at the centres in others: null when the plain curve
     already is, else the points of a route out right, along a clear row and
     in from the left. ends are the two boxes' own centres, never crossed. */
  function freeRoute(st, en, others, ends) {
    var hw = NB.w / 2 + 6, hh = NB.h / 2 + 6;
    var boxes = others.map(function (c) { return [c[0] - hw, c[1] - hh, c[0] + hw, c[1] + hh]; });
    var all = boxes.concat(ends.map(function (c) { return [c[0] - hw + 4, c[1] - hh, c[0] + hw - 4, c[1] + hh]; }));
    function inside(x, y, list) { return list.some(function (b) { return x > b[0] && x < b[2] && y > b[1] && y < b[3]; }); }
    function segHits(p, q, list) {
      return list.filter(function (b) {
        return Math.max(p[0], q[0]) > b[0] && Math.min(p[0], q[0]) < b[2] && Math.max(p[1], q[1]) > b[1] && Math.min(p[1], q[1]) < b[3];
      }).length;
    }
    if (en[0] >= st[0] + 30) {
      var clear = true, c1x = (st[0] + en[0]) / 2;
      for (var i = 1; i < 24 && clear; i++) {
        var t = i / 24, u = 1 - t, x = u * u * u * st[0] + 3 * u * t * c1x + t * t * t * en[0], y = (u * u * u + 3 * u * u * t) * st[1] + (3 * u * t * t + t * t * t) * en[1];
        if (inside(x, y, boxes)) clear = false;
      }
      if (clear) return null;
    }
    var xa = st[0] + 18, xb = en[0] - 18, ys = [(st[1] + en[1]) / 2];
    all.forEach(function (b) { ys.push(b[1] - 10, b[3] + 10); });
    var best = null, bs = Infinity;
    ys.forEach(function (ym) {
      var q = [st, [xa, st[1]], [xa, ym], [xb, ym], [xb, en[1]], en];
      var hits = segHits(q[1], q[2], all) + segHits(q[2], q[3], all) + segHits(q[3], q[4], all);
      var len = Math.abs(ym - st[1]) + Math.abs(xb - xa) + Math.abs(en[1] - ym);
      var sc = hits * 1e6 + len;
      if (sc < bs) { bs = sc; best = q; }
    });
    // A forward link may turn once, halfway, instead, when that is as clear.
    if (en[0] >= st[0] + 30) {
      var xm = (st[0] + en[0]) / 2, z = [st, [xm, st[1]], [xm, en[1]], en];
      var zh = segHits(z[0], z[1], boxes) + segHits(z[1], z[2], all) + segHits(z[2], z[3], boxes);
      if (zh * 1e6 + Math.abs(en[1] - st[1]) + (en[0] - st[0]) <= bs) return z;
    }
    return best;
  }
  function nodeDiagram(A, S, project, view, C) {
    var R = S.rows, gran = view.gran || 'day', o0 = S.start, M = 40;
    var L = view.layout || aoaLayout(A, S, { colW: NB.w + 86, gapY: NB.h + 34, padX: NB.w / 2 + 8, padY: NB.h / 2 + 8 });
    var keyH = NB.h + 30;
    var W = Math.max(L.W, 600), H = L.H + keyH;
    // A narrow diagram is centred under its key; one laid out by hand stays where it was put.
    var ox = L.manual ? 0 : (W - L.W) / 2, sc = new Scene(W, H);
    sc.add({ t: 'rect', x: 0, y: 0, w: W, h: H, fill: C.panel });
    function at(v) { return [v.x + ox, v.y + keyH]; }

    // The key: a box with what each place in it holds, and what D0 is.
    nodeBox(sc, M, 18, { es: 'ES', dur: 'Duration', ef: 'EF', code: 'WBS', name: 'Task name', ls: 'LS', tf: 'Total float', lf: 'LF',
      pct: view.actual ? 60 : null, pctLabel: '%' },
      { C: C, ring: C['chart-text'], sw: 1.2, key: true, nameCol: C.muted, pctCol: C['line-a'] }, null);
    var kx = M + NB.w + 16, per = gran === 'day' ? 4 : 1;
    var keyLines = [['ES, EF', 'earliest start and finish'], ['LS, LF', 'latest start and finish, without delaying the project'],
     [dayTag(0, gran), 'is ' + PS.fmt(o0) + ', the first ' + unitWord(gran, 1) + '; ' + dayTag(per * GRAN[gran].per, gran) + ' is ' + per + ' ' + unitWord(gran, per) + ' later']];
    if (view.actual) keyLines.push(['%', 'complete, the ring filling clockwise; whole with a tick when done']);
    keyLines
      .forEach(function (ln, i) {
        var y = 18 + 20 + i * (keyLines.length > 3 ? 17 : 19), kw = measure(ln[0], 10.5, 600, true) + 8;
        sc.add({ t: 'text', x: kx, y: y, s: ln[0], size: 10.5, weight: 600, fill: C.text, mono: true });
        sc.add({ t: 'text', x: kx + kw, y: y, s: fit(ln[1], W - kx - kw - 16, 11, 400), size: 11, fill: C['chart-text'] });
      });
    sc.add({ t: 'line', x1: M, y1: keyH - 4, x2: W - M, y2: keyH - 4, stroke: C.border, sw: 1 });

    // The links, under the boxes: from a box's right side to the next box's left.
    var pairCount = {}, pairSeen = {};
    A.arrows.forEach(function (a) { var pk = a.from + '>' + a.to; pairCount[pk] = (pairCount[pk] || 0) + 1; });
    var tags = [];
    A.arrows.forEach(function (a, ai) {
      var chain = L.chains[ai], pk = a.from + '>' + a.to;
      var idx = pairSeen[pk] = (pairSeen[pk] || 0) + 1, cnt = pairCount[pk];
      var off = cnt > 1 ? (idx - (cnt + 1) / 2) * 10 : 0;
      var pts = chain.map(at);
      var st = [pts[0][0] + NB.w / 2, pts[0][1] + off], en = [pts[pts.length - 1][0] - NB.w / 2 - 1, pts[pts.length - 1][1] + off];
      var q = [st].concat(pts.slice(1, -1)).concat([en]), ch = chain;
      // Placed by hand, a link may have a box in its way, or run backwards to a box before the one it waits for:
      // then it goes out right, along the clear row nearest and in from the left.
      if (L.manual && q.length === 2) {
        var r = freeRoute(st, en, A.nodes.filter(function (N) { return N.key !== a.from && N.key !== a.to; }).map(function (N) { return at(L.V[N.key]); }), [pts[0], pts[1]]);
        if (r) { q = r; ch = q.map(function (p, i) { return i && i < q.length - 1 ? { lane: true } : {}; }); }
      }
      var rt = route(q, ch, !L.manual), d = rt.d;
      var col = a.critical ? C.gold : C['chart-text'];
      sc.add({ t: 'path', d: d, stroke: col, sw: a.critical ? 2.2 : 1.3, op: a.critical ? 1 : 0.8, cap: 'round', k: 'l' + a.src, cls: 'n-link' });
      head(sc, en, [1, 0], col);
      if (view.page) sc.add({ t: 'path', d: d, stroke: 'transparent', sw: 11, hit: true, cls: 'n-lhit', k: 'l' + a.src });
      var tag = linkTag(a.type, a.lag, gran);
      if (tag) tags.push({ s: tag, x: rt.best[0], y: rt.best[1], col: a.critical ? C.gold : C['chart-text'] });
    });
    tags.forEach(function (t) { sc.add({ t: 'text', x: t.x, y: t.y - 5, s: t.s, size: 10.5, weight: 600, anchor: 'middle', fill: t.col, mono: true, halo: C.panel }); });

    // The boxes.
    var boxes = {};
    function T(days) { return dayTag(days - o0, gran); }
    A.nodes.forEach(function (N) {
      var k = N.row, x = R[k], c = at(L.V[N.key]);
      var x0 = c[0] - NB.w / 2, y0 = c[1] - NB.h / 2;
      boxes[k] = { x0: x0, y0: y0, x1: x0 + NB.w, y1: y0 + NB.h, cx: c[0], cy: c[1] };
      var crit = x.critical, bad = x.late > 0 || (x.over && x.over.length);
      if (bad) sc.add({ t: 'rect', x: x0 - 4, y: y0 - 4, w: NB.w + 8, h: NB.h + 8, rx: 8, stroke: C.negative, sw: 1.4, dash: '3 2' });
      nodeBox(sc, x0, y0, { es: T(x.es), dur: durTag(x.D, gran), ef: T(x.ef), code: x.code, name: x.name || '(no name)',
        ls: T(x.ls), tf: durTag(x.tf, gran), lf: T(x.lf), ms: x.D === 0, pct: view.actual ? x.pct || 0 : null },
        { C: C, ring: crit ? C.gold : C['chart-text'], sw: crit ? 2.2 : 1.2, tfCol: x.tf < 0 ? C['negative-em'] : crit ? C.gold : C['chart-text'],
          nameCol: x.name ? C.text : C.muted }, k);
      if (view.page) sc.add({ t: 'rect', x: x0, y: y0, w: NB.w, h: NB.h, fill: 'transparent', hit: true, cls: 'n-hit', k: k });
    });
    return { scene: sc, layout: L, boxes: boxes };
  }

  /* ══ An export: the drawing with a title, its key and the watermark ══ */
  var EXPORT_W = (global.SharedExport && global.SharedExport.WIDTH) || 940;
  function framed(body, title, sub, keyItems, C) {
    var pad = 22, top = 18, titleH = 24, subH = sub ? 18 : 0, keyH = keyItems.length ? 30 : 0, wmH = 30;
    var W = Math.max(EXPORT_W, Math.ceil(body.w) + pad * 2);
    var H = Math.ceil(top + titleH + subH + 12 + body.h + 10 + keyH + wmH);
    var sc = new Scene(W, H);
    sc.add({ t: 'rect', x: 0, y: 0, w: W, h: H, fill: C.panel });
    sc.add({ t: 'text', x: W / 2, y: 36, s: title, size: 15, weight: 700, anchor: 'middle', fill: C.text });
    if (sub) sc.add({ t: 'text', x: W / 2, y: 55, s: sub, size: 11.5, anchor: 'middle', fill: C.muted });
    var ox = Math.round((W - body.w) / 2), oy = top + titleH + subH + 12;
    body.items.forEach(function (o) { if (!o.hit) sc.add(shift(o, ox, oy)); });
    // The key, centred under the drawing.
    var ky = oy + body.h + 22, widths = keyItems.map(function (it) { return 26 + measure(it.label, 11.5, 500) + 18; });
    var tot = widths.reduce(function (s, w) { return s + w; }, 0), kx = (W - tot) / 2;
    keyItems.forEach(function (it, i) {
      swatch(sc, it, kx, ky - 4, C);
      sc.add({ t: 'text', x: kx + 26, y: ky, s: it.label, size: 11.5, weight: 500, fill: C.text });
      kx += widths[i];
    });
    var wmX = W - 12 - WM_PATH_W, wmY = H - 11;
    sc.add({ t: 'path', d: WM_PATH, tx: wmX, ty: wmY, fill: C.text, op: 0.22 });
    sc.add({ t: 'image', src: WM_LOGO_SRC, x: wmX - 4 - 13, y: wmY - 13 + 2, w: 13, h: 13, op: 0.22 });
    return sc;
  }
  function swatch(sc, it, x, y, C) {
    if (it.kind === 'bar') sc.add({ t: 'rect', x: x, y: y - 5, w: 20, h: 10, rx: 2.5, fill: it.color });
    else if (it.kind === 'diamond') sc.add({ t: 'poly', pts: [[x + 10, y - 6], [x + 16, y], [x + 10, y + 6], [x + 4, y]], fill: it.color });
    else if (it.kind === 'line') sc.add({ t: 'line', x1: x, y1: y, x2: x + 20, y2: y, stroke: it.color, sw: it.sw || 1.6, dash: it.dash });
    else if (it.kind === 'flag') { sc.add({ t: 'line', x1: x + 10, y1: y - 6, x2: x + 10, y2: y + 6, stroke: it.color, sw: 1.4, dash: '2 2' }); sc.add({ t: 'poly', pts: [[x + 5.5, y - 7], [x + 14.5, y - 7], [x + 10, y - 1]], fill: it.color }); }
    else if (it.kind === 'ring') sc.add({ t: 'circle', cx: x + 10, cy: y, r: 6, fill: 'none', stroke: it.color, sw: 2 });
    else if (it.kind === 'box') sc.add({ t: 'rect', x: x + 1, y: y - 5, w: 18, h: 10, rx: 2, fill: 'none', stroke: it.color, sw: it.sw || 1.6 });
    else if (it.kind === 'part') {
      // A bar hollow as planned, solid as far as it is complete.
      sc.add({ t: 'path', d: barPart(x, y - 5, 20, 10, 2.5, 0.55), fill: it.color });
      sc.add({ t: 'rect', x: x + 0.7, y: y - 4.3, w: 18.6, h: 8.6, rx: 2, fill: 'none', stroke: it.color, sw: 1.4 });
    }
    else if (it.kind === 'pill') drawBadge(sc, x + 10, y, { done: false, s: '45%', w: 26, h: 13 }, it.color, C);
    else if (it.kind === 'progress') progressRing(sc, x + 10, y, 7, 60, it.color, C, '');
  }
  function shift(o, dx, dy) {
    var c = {};
    Object.keys(o).forEach(function (k) { c[k] = o[k]; });
    if (o.t === 'rect' || o.t === 'image' || o.t === 'text') { c.x = o.x + dx; c.y = o.y + dy; }
    else if (o.t === 'line') { c.x1 = o.x1 + dx; c.x2 = o.x2 + dx; c.y1 = o.y1 + dy; c.y2 = o.y2 + dy; }
    else if (o.t === 'circle') { c.cx = o.cx + dx; c.cy = o.cy + dy; }
    else if (o.t === 'poly') c.pts = o.pts.map(function (p) { return [p[0] + dx, p[1] + dy]; });
    else if (o.t === 'path') { c.tx = (o.tx || 0) + dx; c.ty = (o.ty || 0) + dy; }
    return c;
  }

  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error('the image could not be drawn')); };
      img.src = src;
    });
  }
  function fontsReady() {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    return Promise.all(['700 12px "DM Sans"', '600 12px "DM Sans"', '500 12px "DM Sans"', '400 12px "DM Sans"', '500 12px "DM Mono"'].map(function (f) {
      return document.fonts.load(f);
    })).catch(function () {});
  }
  function toPngBlob(scene) {
    return Promise.all([fontsReady(), loadImage(WM_LOGO_SRC).catch(function () { return null; })]).then(function (r) {
      var images = {};
      if (r[1]) images[WM_LOGO_SRC] = r[1];
      var k = 2, area = scene.w * scene.h * 4;
      if (area > 120e6) k = Math.max(0.5, Math.sqrt(120e6 / (scene.w * scene.h)));
      var c = toCanvas(scene, k, images);
      return new Promise(function (resolve, reject) {
        c.toBlob(function (b) { if (b) resolve(b); else reject(new Error('the image could not be drawn')); }, 'image/png');
      });
    });
  }

  global.PSDraw = {
    palette: palette, measure: measure, fit: fit, wrapLines: wrapLines, Scene: Scene, toSvg: toSvg, toCanvas: toCanvas, toPngBlob: toPngBlob,
    gantt: gantt, fitPpd: fitPpd, chartRange: chartRange, arrow: arrow, node: nodeDiagram, aoaLayout: aoaLayout, arrowGeom: arrowGeom, NB: NB, framed: framed, visibleRows: visibleRows,
    GRAN: GRAN, inUnit: inUnit, unitWord: unitWord, unitShort: unitShort, durTag: durTag, dayTag: dayTag, linkTag: linkTag,
    snap: snap, gridAfter: gridAfter
  };
})(typeof window !== 'undefined' ? window : globalThis);
