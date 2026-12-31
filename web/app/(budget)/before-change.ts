import { Component } from "react";

type Props = { of: string; tell(): void };

/**
 * Tells just before React changes the page because `of` is another one. Where things stood can only be seen then: by the
 * time of a layout effect they stand in their new places. Hooks have nothing for this, so it is a class.
 */
export class BeforeChange extends Component<Props> {
  getSnapshotBeforeUpdate(last: Props) {
    if (last.of !== this.props.of) this.props.tell();
    return null;
  }

  /** React asks for it beside the one above. */
  componentDidUpdate() {}

  render() {
    return null;
  }
}
