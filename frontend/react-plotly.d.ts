declare module "react-plotly.js/factory" {
  export default function createPlot<P>(plotly: typeof import("plotly.js")): import("react").ComponentType<P>
}

declare module "plotly.js/dist/plotly-basic.min" {
  import * as Plotly from "plotly.js"
  export = Plotly
}
