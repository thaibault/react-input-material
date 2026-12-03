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
    KeyboardEvent as ReactKeyboardEvent, ReactElement, SetStateAction
} from 'react'

import type {IconProperties} from '../implementations/type'

import type {Properties} from '../components/TextInput/type'
import type {IconPresetContext} from '../components/TextInput/render'

import {describe, expect, jest, test} from '@jest/globals'

import TextInput from '../components/TextInput/index'
import {
    applyIconPreset,
    determineNativeType,
    determineSuggestions,
    wrapAnimationConditionally,
    wrapIconWithTooltip
} from '../components/TextInput/render'
// endregion
type PresetOptions = IconProperties & {
    onClick: (event: ReactKeyboardEvent) => void
    onKeyDown: (event: ReactKeyboardEvent) => void
    tooltip?: string
}
/**
 * Creates a minimal keyboard event.
 * @param code - Pressed key code.
 * @returns Created event mock.
 */
const createKeyboardEvent = (code: string): ReactKeyboardEvent => ({
    code,
    preventDefault: jest.fn(),
    stopPropagation: jest.fn()
} as unknown as ReactKeyboardEvent)
/**
 * Creates an icon preset context with mocked callbacks.
 * @param properties - Properties to provide.
 * @returns Created context.
 */
const createContext = (
    properties: Partial<Properties<string>>
): IconPresetContext<string> => ({
    controlled: false,
    onChange: jest.fn(),
    onChangeValue: jest.fn(),
    properties: properties as Properties<string>,
    setHidden: jest.fn(),
    transformer: TextInput.transformer
})

describe('TextInput/render', () => {
    test('determineNativeType', () => {
        for (const [expected, properties, useSuggestions] of [
            ['text', {type: 'string'}, false],
            ['password', {hidden: true, type: 'string'}, false],
            ['search', {type: 'string'}, true],
            ['datetime-local', {type: 'datetime'}, false],
            ['date', {type: 'date'}, false],
            ['time', {type: 'time'}, false],
            ['number', {type: 'number'}, false]
        ] as Array<[string, Partial<Properties<string>>, boolean]>)
            expect(determineNativeType(
                properties as Properties<string>,
                TextInput.transformer,
                useSuggestions
            )).toStrictEqual(expected)
    })
    test('applyIconPreset without preset', () => {
        const context = createContext({})

        expect(applyIconPreset(undefined, context)).toBeUndefined()
        expect(applyIconPreset('search', context)).toStrictEqual({
            domNodeProperties: {'aria-hidden': true, 'tab-index': -1},
            icon: 'search'
        })

        const onClick = jest.fn()
        expect(applyIconPreset({icon: 'search', onClick}, context))
            .toStrictEqual({icon: 'search', onClick})
    })
    test('applyIconPreset clear preset', () => {
        const context = createContext({
            default: 'default', model: {trim: false}, value: 'value'
        } as unknown as Partial<Properties<string>>)
        const options =
            applyIconPreset('clear_preset', context) as PresetOptions

        expect(options.tooltip).toStrictEqual('Clear input')
        expect(options.componentProperties)
            .toStrictEqual({'aria-hidden': 'false', 'tab-index': 0})

        options.onKeyDown(createKeyboardEvent('KeyA'))
        expect(context.onChangeValue).not.toHaveBeenCalled()

        const preventDefault = jest.fn()
        options.onKeyDown({
            code: 'Enter', preventDefault, stopPropagation: jest.fn()
        } as unknown as ReactKeyboardEvent)
        expect(preventDefault).toHaveBeenCalled()
        expect(context.onChangeValue).toHaveBeenCalledWith('default')

        // NOTE: Nothing to clear if the value equals the default value.
        expect((applyIconPreset(
            'clear_preset', createContext({default: 'a', value: 'a'})
        ) as PresetOptions).componentProperties)
            .toStrictEqual({'aria-hidden': 'true', 'tab-index': -1})
    })
    test('applyIconPreset password preset', () => {
        const properties: Partial<Properties<string>> = {hidden: true}
        const context = createContext(properties)
        const options =
            applyIconPreset('password_preset', context) as PresetOptions

        expect(options.tooltip).toStrictEqual('Show password')

        options.onClick(createKeyboardEvent('Space'))
        const updater = (context.setHidden as jest.Mock).mock.calls[0][0] as
            (value: SetStateAction<boolean | undefined>) => boolean
        expect(updater(undefined)).toStrictEqual(false)
        expect(properties.hidden).toStrictEqual(false)
        expect(context.onChange).toHaveBeenCalledTimes(1)

        expect((applyIconPreset('password_preset', createContext(
            {hidden: false}
        )) as PresetOptions).tooltip).toStrictEqual('Hide password')
    })
    test('wrapIconWithTooltip', () => {
        expect(wrapIconWithTooltip(undefined)).toBeUndefined()
        expect(wrapIconWithTooltip({icon: 'search'}))
            .toStrictEqual({icon: 'search'})

        const options = {icon: 'search', tooltip: 'Search'}
        const result = wrapIconWithTooltip(options) as IconProperties
        expect(result.strategy).toStrictEqual('component')
        expect(result).not.toHaveProperty('tooltip')
        expect((result.icon as ReactElement).props)
            .toHaveProperty('value', 'Search')
        // NOTE: Given options are left untouched.
        expect(options).toStrictEqual({icon: 'search', tooltip: 'Search'})
    })
    test('wrapAnimationConditionally', () => {
        expect(wrapAnimationConditionally('a', true, false))
            .toStrictEqual('a')
        expect(wrapAnimationConditionally('a', false, false))
            .toStrictEqual('')
        expect(wrapAnimationConditionally('a', {in: true}, false))
            .toStrictEqual('a')
        expect(wrapAnimationConditionally('a', {in: false}, false))
            .toStrictEqual('')
        expect((wrapAnimationConditionally('a', true) as ReactElement).props)
            .toMatchObject({children: 'a', in: true})
        expect((wrapAnimationConditionally('a') as ReactElement).props)
            .toMatchObject({children: 'a'})
    })
    test('determineSuggestions', () => {
        const labels = ['Apple pie', 'Banana', 'Pineapple']
        const values = ['apple', 'banana', 'pineapple']

        const unused = determineSuggestions(
            {} as Properties<string>, null, labels, values
        )
        expect(unused.useSuggestions).toStrictEqual(false)
        expect(unused.currentSuggestionLabels).toStrictEqual([])

        const properties = {
            representation: 'apple', searchSelection: true
        } as Properties<string>
        const result = determineSuggestions(properties, null, labels, values)
        expect(result.useSuggestions).toStrictEqual(true)
        expect(properties.suggestSelection).toStrictEqual(false)
        expect(result.currentSuggestionLabels)
            .toStrictEqual(['Apple pie', 'Pineapple'])
        expect(result.currentSuggestionValues)
            .toStrictEqual(['apple', 'pineapple'])
        expect(result.currentRenderableSuggestions).toHaveLength(2)

        const children = jest.fn((
            {index}: {index: number}
        ): null | ReactElement => index === 1 ? <span>b</span> : null)
        const custom = determineSuggestions(
            {
                children, representation: 'x', suggestSelection: true
            } as unknown as Properties<string>,
            null,
            labels,
            values
        )
        expect(children).toHaveBeenCalledTimes(3)
        expect(custom.currentSuggestionLabels).toStrictEqual(['Banana'])
        expect(custom.currentSuggestionValues).toStrictEqual(['banana'])
    })
})
