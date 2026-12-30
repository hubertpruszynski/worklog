import { Toast as Primitive } from 'radix-ui'
import { Button } from './button'

export function Toast({ dismiss, undo, children }) {
  return <Primitive.Provider duration={5000}>
    <Primitive.Root className="toast" onOpenChange={open => { if (!open) dismiss() }}>
      <Primitive.Description>{children}</Primitive.Description>
      {undo && <Primitive.Action asChild altText="Undo the calendar change">
        <Button onClick={undo}>Undo</Button>
      </Primitive.Action>}
    </Primitive.Root>
    <Primitive.Viewport className="toastViewport" />
  </Primitive.Provider>
}
