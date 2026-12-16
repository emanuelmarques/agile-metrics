import * as echarts from 'echarts';
import { useEffect, useRef } from 'react';
import { useTheme, type Theme } from '../theme.ts';

interface Props {
  option: (theme: Theme) => echarts.EChartsCoreOption;
  name: string;
  height?: number;
  onItemClick?: (params: any) => void;
  /** Range chosen with the slider or by scrolling, in axis values. */
  onZoom?: (range: [number, number]) => void;
}

export function Chart({ option, name, height = 420, onItemClick, onZoom }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const chart = useRef<echarts.ECharts | null>(null);
  const handlers = useRef({ onItemClick, onZoom });
  handlers.current = { onItemClick, onZoom };
  const theme = useTheme();

  useEffect(() => {
    const instance = echarts.init(host.current!);
    chart.current = instance;
    instance.on('click', (params) => handlers.current.onItemClick?.(params));
    instance.on('datazoom', () => {
      const zoom = (instance.getOption() as any).dataZoom?.[0];
      if (zoom?.startValue !== undefined) handlers.current.onZoom?.([Math.round(zoom.startValue), Math.round(zoom.endValue)]);
    });
    const resize = new ResizeObserver(() => instance.resize());
    resize.observe(host.current!);
    return () => {
      resize.disconnect();
      instance.dispose();
      chart.current = null;
    };
  }, []);

  useEffect(() => {
    const built = option(theme) as any;
    const axis = (a: any) => ({
      axisLine: { lineStyle: { color: theme.grid } },
      axisLabel: { color: theme.muted, ...a?.axisLabel },
      nameTextStyle: { color: theme.muted },
      splitLine: { lineStyle: { color: theme.grid }, ...a?.splitLine },
    });
    const styled = (a: any): any => (Array.isArray(a) ? a.map(styled) : a && { ...a, ...axis(a) });
    chart.current?.setOption(
      {
        color: theme.series,
        animation: false,
        textStyle: { color: theme.text, fontFamily: getComputedStyle(document.body).fontFamily },
        toolbox: {
          right: 8,
          top: 0,
          itemSize: 14,
          feature: { saveAsImage: { name, title: 'Save as PNG', backgroundColor: theme.surface, pixelRatio: 2 } },
          iconStyle: { borderColor: theme.muted },
        },
        ...built,
        xAxis: styled(built.xAxis),
        yAxis: styled(built.yAxis),
        // The legend gets its own row, so it never sits on the axis name.
        legend: built.legend ? { textStyle: { color: theme.text }, ...built.legend, top: 8, left: 8 } : { show: false },
        grid: built.legend ? { ...built.grid, top: 72 } : built.grid,
        tooltip: {
          backgroundColor: theme.surface,
          borderColor: theme.grid,
          textStyle: { color: theme.text },
          confine: true,
          extraCssText: 'border-radius:8px;box-shadow:0 8px 24px rgb(0 0 0 / .16)',
          ...built.tooltip,
        },
      },
      // Merging keeps the range slider alive while it is being dragged.
      { replaceMerge: ['series', 'xAxis', 'yAxis', 'legend'] },
    );
  });

  return <div ref={host} className="chart" style={{ height }} role="img" aria-label={name} />;
}
