// #!/usr/bin/env babel-node
// -*- coding: utf-8 -*-
'use strict'
/* !
    region header
    Copyright Torben Sickert (info["~at~"]tsickert.com) 16.12.2012

    License
    -------

    This library written by Torben Sickert stands under a creative commons
    naming 4.0 international license.
    See https://creativecommons.org/licenses/by/4.0/deed.de
    endregion
*/
// region imports
import type {
    Dispatch,
    FocusEvent as ReactFocusEvent,
    KeyboardEvent as ReactKeyboardEvent,
    MouseEvent as ReactMouseEvent,
    SetStateAction
} from 'react'
import type {GenericEvent} from 'react-generic-tools/type'

import type {
    ModelState, Properties, Props, ValueState
} from '../components/TextInput/type'
import type {EventHandlerContext} from '../components/TextInput/eventHandlers'

import {copy, extend} from 'clientnode'
import {
    afterEach, beforeEach, describe, expect, jest, test
} from '@jest/globals'
import prepareTestEnvironment from 'react-generic-tools/testHelper'

import TextInput from '../components/TextInput/index'
import {useEventHandlers} from '../components/TextInput/eventHandlers'
import {
    deriveMissingPropertiesFromState, getConsolidatedProperties
} from '../components/TextInput/properties'
// endregion
const {runHook} = prepareTestEnvironment(beforeEach, afterEach)

type Handlers = ReturnType<typeof useEventHandlers<string>>
/**
 * Emulates a react state: Applies values or updater functions.
 * @param initialValue - Initial state value.
 * @returns Getter and mocked setter.
 */
const createState = <Value>(initialValue: Value): {
    get: () => Value
    set: Dispatch<SetStateAction<Value>> & jest.Mock
} => {
    let value = initialValue

    return {
        get: () => value,
        set: jest.fn((update: SetStateAction<Value>): void => {
            value = typeof update === 'function' ?
                (update as (oldValue: Value) => Value)(value) :
                update
        }) as unknown as Dispatch<SetStateAction<Value>> & jest.Mock
    }
}
/**
 * Consolidates given properties like the component does on its first render.
 * @param given - Properties to apply.
 * @returns Consolidated properties.
 */
const consolidate = (given: Props<string>): Properties<string> => {
    const properties: Props<string> = extend<Props<string>>(
        true, copy(TextInput.defaultProperties as Props<string>), given
    )

    deriveMissingPropertiesFromState<string>(
        properties,
        {
            editorIsActive: false,
            hidden: undefined,
            showDeclaration: false,
            valueState: {
                modelState: {...TextInput.defaultModelState},
                representation: undefined,
                value: null
            }
        },
        false
    )

    return getConsolidatedProperties<string>(
        properties,
        TextInput.defaultProperties,
        TextInput.transformer,
        // NOTE: Controlled inputs trigger callbacks synchronously.
        true
    )
}
/**
 * Creates event handlers for given properties and context overwrites.
 * @param given - Properties to apply.
 * @param overwrites - Context values to overwrite.
 * @returns Handlers, consolidated properties and emulated states.
 */
const createHandlers = (
    given: Props<string> = {},
    overwrites: Partial<EventHandlerContext<string>> = {}
) => {
    const properties = consolidate(given)
    const valueState = createState<ValueState<string, ModelState>>({
        modelState: {...TextInput.defaultModelState},
        representation: properties.representation,
        value: properties.value ?? null
    })
    const editorIsActive = createState<boolean>(false)
    const isSuggestionOpen = createState<boolean>(false)
    const selection =
        createState<AbortController | Properties['selection'] | undefined>(
            undefined
        )
    const showDeclaration = createState<boolean>(false)

    const context: EventHandlerContext<string> = {
        controlled: true,
        currentSuggestionLabels: [],
        defaultProperties: TextInput.defaultProperties,
        inputReference: null,
        isSelection: false,
        menuReference: null,
        normalizedSelection: null,
        properties,
        propertiesChangedIndicator: {},
        representationControlled: false,
        setEditorIsActive: editorIsActive.set,
        setIsSuggestionOpen: isSuggestionOpen.set,
        setSelection: selection.set,
        setShowDeclaration: showDeclaration.set,
        setValueState: valueState.set,
        transformer: TextInput.transformer,
        useSuggestions: false,
        wrapperReference: null,
        ...overwrites
    }

    const handlers = runHook<Handlers, [EventHandlerContext<string>]>(
        useEventHandlers<string>, {parameters: [context]}
    ).result.value

    return {
        editorIsActive,
        handlers,
        isSuggestionOpen,
        properties,
        selection,
        showDeclaration,
        valueState
    }
}
/**
 * Creates a minimal event.
 * @param values - Event properties.
 * @returns Created event mock.
 */
const createEvent = <EventType = GenericEvent>(
    values: Record<string, unknown> = {}
): EventType => {
    const event = {
        preventDefault: jest.fn(), stopPropagation: jest.fn(), ...values
    }

    return event as unknown as EventType
}

describe('TextInput/eventHandlers', () => {
    test('onFocus and onTouch', () => {
        const onChangeState = jest.fn()
        const onFocus = jest.fn()
        const onTouch = jest.fn()
        const {handlers, isSuggestionOpen, properties, valueState} =
            createHandlers({onChangeState, onFocus, onTouch})

        handlers.triggerOnFocusAndOpenSuggestions(
            createEvent<ReactFocusEvent>()
        )

        expect(isSuggestionOpen.get()).toStrictEqual(true)
        expect(onFocus).toHaveBeenCalledTimes(1)
        expect(onTouch).toHaveBeenCalledTimes(1)
        expect(onChangeState).toHaveBeenCalledTimes(1)
        expect(properties.focused).toStrictEqual(true)
        expect(properties.touched).toStrictEqual(true)
        expect(valueState.get().modelState).toMatchObject(
            {focused: true, touched: true, untouched: false}
        )

        // NOTE: An already touched and focused input changes nothing.
        handlers.onFocus(createEvent<ReactFocusEvent>())
        expect(onChangeState).toHaveBeenCalledTimes(1)
        expect(onTouch).toHaveBeenCalledTimes(2)
    })
    test('onBlur', () => {
        const onBlur = jest.fn()
        const onChangeState = jest.fn()
        const {handlers, isSuggestionOpen, properties, valueState} =
            createHandlers({onBlur, onChangeState, value: 'a'})

        handlers.onFocus(createEvent<ReactFocusEvent>())
        handlers.onBlur(createEvent<ReactFocusEvent<HTMLDivElement>>())

        expect(isSuggestionOpen.set).toHaveBeenCalledWith(false)
        expect(onBlur).toHaveBeenCalledTimes(1)
        expect(properties.focused).toStrictEqual(false)
        expect(properties.visited).toStrictEqual(true)
        expect(valueState.get().modelState)
            .toMatchObject({focused: false, visited: true})
        expect(valueState.get().value).toStrictEqual('a')
    })
    test('onBlur within the component', () => {
        const wrapper = document.createElement('div')
        const inner = document.createElement('input')
        wrapper.appendChild(inner)
        const onBlur = jest.fn()
        const {handlers, valueState} = createHandlers(
            {onBlur}, {wrapperReference: wrapper}
        )
        const state = valueState.get()

        handlers.onBlur(createEvent<ReactFocusEvent<HTMLDivElement>>(
            {relatedTarget: inner}
        ))

        expect(valueState.get()).toBe(state)
        expect(onBlur).not.toHaveBeenCalled()
    })
    test('onChangeValue', () => {
        const onChange = jest.fn()
        const onChangeValue = jest.fn()
        const {handlers, isSuggestionOpen, valueState} =
            createHandlers({onChange, onChangeValue})

        handlers.onChangeValue(createEvent({target: {value: 'b'}}))

        expect(isSuggestionOpen.get()).toStrictEqual(true)
        expect(valueState.get().value).toStrictEqual('b')
        expect(valueState.get().representation).toStrictEqual('b')
        expect(onChangeValue).toHaveBeenCalledTimes(1)
        expect(onChange).toHaveBeenCalled()
    })
    test('onChangeValue with selected suggestion', () => {
        const onSelect = jest.fn()
        const {handlers, valueState} = createHandlers(
            {onSelect, selection: [{label: 'One', value: 'one'}]},
            {
                currentSuggestionLabels: ['One'],
                normalizedSelection: [{label: 'One', value: 'one'}],
                useSuggestions: true
            }
        )

        handlers.onChangeValue('one', 0)

        expect(valueState.get().value).toStrictEqual('one')
        expect(valueState.get().representation).toStrictEqual('One')
        expect(onSelect).toHaveBeenCalledTimes(1)
    })
    test('onChangeValue with suggestion creator', async () => {
        const syncResults = createHandlers(
            {suggestionCreator: () => [{label: 'One', value: 'one'}]},
            {useSuggestions: true}
        )
        syncResults.handlers.onChangeValue('One')
        expect(syncResults.selection.get())
            .toStrictEqual([{label: 'One', value: 'one'}])
        expect(syncResults.valueState.get().value).toStrictEqual('one')

        let resolve: (value: Properties['selection']) => void = () => {
            // Will be replaced.
        }
        const asyncResults = createHandlers(
            {
                suggestionCreator: () =>
                    new Promise<Properties['selection']>((given) => {
                        resolve = given
                    })
            },
            {useSuggestions: true}
        )
        asyncResults.handlers.onChangeValue('Two')
        // NOTE: The pending request can be aborted by subsequent changes.
        expect(asyncResults.selection.get()).toBeInstanceOf(AbortController)
        expect(asyncResults.valueState.get().representation)
            .toStrictEqual('Two')

        resolve([{label: 'Two', value: 'two'}])
        await Promise.resolve()

        expect(asyncResults.selection.get())
            .toStrictEqual([{label: 'Two', value: 'two'}])
        expect(asyncResults.valueState.get().value).toStrictEqual('two')
    })
    test('onChangeEditorIsActive and onChangeShowDeclaration', () => {
        const onChangeEditorIsActive = jest.fn()
        const onChangeShowDeclaration = jest.fn()
        const {editorIsActive, handlers, properties, showDeclaration} =
            createHandlers({onChangeEditorIsActive, onChangeShowDeclaration})
        const preventDefault = jest.fn()
        const event = createEvent<ReactMouseEvent>({preventDefault})

        handlers.onChangeEditorIsActive(event)
        expect(preventDefault).toHaveBeenCalled()
        expect(editorIsActive.get()).toStrictEqual(true)
        expect(properties.editorIsActive).toStrictEqual(true)
        expect(onChangeEditorIsActive)
            .toHaveBeenCalledWith(true, event, properties)

        handlers.onChangeShowDeclaration()
        expect(showDeclaration.get()).toStrictEqual(true)
        expect(onChangeShowDeclaration).toHaveBeenCalledTimes(1)
    })
    test('onKeyDown', () => {
        const onKeyDown = jest.fn()
        const input = document.createElement('input')
        const focusItem = jest.fn()
        const {handlers} = createHandlers({onKeyDown}, {
            inputReference: {input} as unknown as
                EventHandlerContext<string>['inputReference'],
            isSelection: true,
            menuReference: {focusItem} as unknown as
                EventHandlerContext<string>['menuReference'],
            useSuggestions: true
        })

        handlers.onKeyDown(createEvent<ReactKeyboardEvent>(
            {code: 'ArrowDown', target: input}
        ))
        expect(focusItem).toHaveBeenCalledWith(0)

        const stopPropagation = jest.fn()
        handlers.onKeyDown(
            createEvent<ReactKeyboardEvent>({code: 'Enter', stopPropagation})
        )
        expect(stopPropagation).toHaveBeenCalled()
        expect(onKeyDown).toHaveBeenCalledTimes(2)
    })
    test('onKeyUp and onClick', () => {
        const onClick = jest.fn()
        const onKeyUp = jest.fn()
        const onSelectionChange = jest.fn()
        const onTouch = jest.fn()
        const {handlers} =
            createHandlers({onClick, onKeyUp, onSelectionChange, onTouch})

        // NOTE: Events without key code (like password fillers) are ignored.
        handlers.onKeyUp(createEvent<ReactKeyboardEvent>())
        expect(onKeyUp).not.toHaveBeenCalled()

        handlers.onKeyUp(createEvent<ReactKeyboardEvent>({code: 'KeyA'}))
        expect(onKeyUp).toHaveBeenCalledTimes(1)
        expect(onSelectionChange).toHaveBeenCalledTimes(1)

        handlers.onClick(createEvent<ReactMouseEvent>())
        expect(onClick).toHaveBeenCalledTimes(1)
        expect(onSelectionChange).toHaveBeenCalledTimes(2)
        expect(onTouch).toHaveBeenCalledTimes(1)
    })
})
